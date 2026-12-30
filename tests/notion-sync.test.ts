import test from "node:test";
import assert from "node:assert/strict";
import { listSyncedPRs, normalizeDatabaseId, syncPRToNotion } from "../src/lib/notion-sync.ts";
import { fetchPRDetail } from "../src/lib/pr.ts";
import { DB, installFakes, makePR } from "./fake-apis.ts";

const UUID = "01234567-89ab-cdef-0123-456789abcdef";

test("reads database IDs from IDs and URLs", () => {
  const view = "f".repeat(32);
  for (const input of [DB, UUID, ` ${DB.toUpperCase()} `, `https://www.notion.so/ws/${DB}?v=${view}`,
    `https://www.notion.so/ws/Feed-abc-${DB}?v=${view}#x`, `https://app.notion.com/p/ws/${DB}/`]) {
    assert.equal(normalizeDatabaseId(input), UUID, input);
  }
  for (const input of ["", "abc", `${DB}0`, `https://www.notion.so/ws/Page?v=${view}`]) {
    assert.equal(normalizeDatabaseId(input), null, input);
  }
});

test("creates a page and adds missing columns", async () => {
  const n = installFakes();
  const result = await syncPRToNotion("t", DB, makePR(), "o/r");
  assert.equal(result.action, "created");
  assert.equal(n.pages[0].properties.Title.title[0].text.content, "[#1] feat: add login");
  assert.equal(n.columns["Sync State"].type, "rich_text");
  assert.ok(n.pages[0].children.length <= 10, "page should stay small");
});

test("the same PR number in another repo gets its own page", async () => {
  const n = installFakes();
  await syncPRToNotion("t", DB, makePR(), "o/r");
  assert.equal((await syncPRToNotion("t", DB, makePR(), "o/other")).action, "created");
  assert.equal(n.pages.length, 2);
});

test("an unchanged PR adds no blocks", async () => {
  const n = installFakes();
  await syncPRToNotion("t", DB, makePR(), "o/r");
  n.calls.length = 0;
  assert.equal((await syncPRToNotion("t", DB, makePR(), "o/r")).action, "unchanged");
  assert.ok(!n.calls.some((c) => c.includes("/blocks/")));
});

test("a changed PR replaces our blocks and keeps people's notes", async () => {
  const n = installFakes();
  await syncPRToNotion("t", DB, makePR(), "o/r");
  n.addNote(n.pages[0], "note in the middle", 2);
  n.addNote(n.pages[0], "note at the end");
  const before = n.pages[0].children.length;
  assert.equal((await syncPRToNotion("t", DB, makePR({ body: "New text" }), "o/r")).action, "updated");
  const texts = n.texts(n.pages[0]);
  assert.ok(texts.includes("New text") && !texts.includes("Adds login"));
  assert.ok(texts.includes("note in the middle"));
  assert.equal(texts.at(-1), "note at the end");
  assert.equal(texts.length, before);
});

test("pages from the old version are replaced up to the footer", async () => {
  const n = installFakes();
  await syncPRToNotion("t", DB, makePR(), "o/r");
  n.pages[0].properties["Sync State"] = { rich_text: [] };
  n.pages[0].children.pop();
  n.addNote(n.pages[0], "Synced by Git-to-Notion on 1/1/2026");
  n.addNote(n.pages[0], "my note");
  await syncPRToNotion("t", DB, makePR({ body: "New text" }), "o/r");
  const texts = n.texts(n.pages[0]);
  assert.ok(!texts.includes("Adds login"));
  assert.equal(texts.at(-1), "my note");
});

test("without saved state or footer, nothing is deleted", async () => {
  const n = installFakes();
  await syncPRToNotion("t", DB, makePR(), "o/r");
  n.pages[0].properties["Sync State"] = { rich_text: [] };
  n.pages[0].children = [];
  n.addNote(n.pages[0], "only a note");
  await syncPRToNotion("t", DB, makePR(), "o/r");
  assert.equal(n.texts(n.pages[0])[0], "only a note");
});

test("long descriptions and large PRs stay within Notion's limits", async () => {
  installFakes();
  const files = Array.from({ length: 300 }, (_, i) => ({
    filename: `src/${"x".repeat(100)}${i}.ts`, status: "added" as const, additions: 1, deletions: 0, changes: 1, patch: "+" + "y".repeat(9000),
  }));
  const body = "a".repeat(1999) + "😀".repeat(3000) + "\n## H\ntext".repeat(200);
  const result = await syncPRToNotion("t", DB, makePR({ body, files, changed_files: 300 }), "o/r");
  assert.equal(result.action, "created");
});

test("waits and retries when rate limited", async () => {
  const n = installFakes();
  n.failures.push(n.json({ code: "rate_limited" }, 429, { "retry-after": "0" }));
  assert.equal((await syncPRToNotion("t", DB, makePR(), "o/r")).action, "created");
});

test("explains the free block limit and wrong column types", async () => {
  const n = installFakes();
  n.failures.push(n.json({ code: "restricted_resource", additional_data: { block_limit: "block_creation" } }, 403));
  await assert.rejects(syncPRToNotion("t", DB, makePR(), "o/r"), /used all of its free blocks/);
  n.columns.Status = { type: "status" };
  await assert.rejects(syncPRToNotion("t", DB, makePR(), "o/r"), /"Status" has type "status" but must be "select"/);
});

test("fetches every page of files and unique approvers", async () => {
  const files = Array.from({ length: 150 }, (_, i) => ({ filename: `f${i}` }));
  const review = (state: string, login: string) => ({ state, user: { login } });
  installFakes({ pr: { ...makePR(), user: null }, files, reviews: [review("APPROVED", "a"), review("APPROVED", "a"), review("COMMENTED", "b")] });
  const pr = await fetchPRDetail("t", "o", "r", 1);
  assert.equal(pr.files.length, 150);
  assert.deepEqual(pr.approvers, ["a"]);
  assert.equal(pr.user.login, "ghost");
});

test("lists synced PRs of one repo across result pages", async () => {
  installFakes();
  assert.deepEqual(await listSyncedPRs("t", DB, "o/r"), []);
  await syncPRToNotion("t", DB, makePR({ number: 999 }), "o/other");
  for (let number = 1; number <= 101; number++) await syncPRToNotion("t", DB, makePR({ number }), "o/r");
  const synced = await listSyncedPRs("t", DB, "o/r");
  assert.equal(synced.length, 101);
  assert.deepEqual(synced[100], { number: 101, url: "https://notion/p", impact: "LOW" });
});
