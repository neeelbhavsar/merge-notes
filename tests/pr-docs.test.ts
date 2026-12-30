import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { descriptionBlocks, getAlerts, getArea, getLinkedIssues, getSmartTags, richText } from "../src/lib/pr-docs.ts";
import { isValidSignature } from "../src/lib/webhook.ts";
import { makePR } from "./fake-apis.ts";

const file = (filename: string, patch = "") => ({ filename, patch, status: "modified" as const, additions: 1, deletions: 0, changes: 1 });

test("tags come from the title prefix, then from whole words", () => {
  const tags = (title: string) => getSmartTags(makePR({ title, files: [] }));
  assert.deepEqual(tags("fix(api): add retry"), ["🐛 Bug Fix"]);
  assert.deepEqual(tags("Add login"), ["✨ Feature"]);
  assert.deepEqual(tags("Update address and author prefix"), ["🔧 Maintenance"]);
  assert.deepEqual(tags("chore: bump"), ["🔧 Maintenance"]);
});

test("groups files by area", () => {
  const cases: Record<string, string> = {
    "src/app/api/users/route.ts": "API", "src/components/Button.tsx": "UI", "prisma/schema.prisma": "Database",
    "src/api/users.test.ts": "Tests", "README.md": "Docs", "package.json": "Config", ".github/workflows/ci.yml": "CI & Deploy", "src/lib/x.ts": "Other",
  };
  for (const [name, area] of Object.entries(cases)) assert.equal(getArea(name), area, name);
});

test("alerts on new packages, env variables and migrations only", () => {
  const alerts = getAlerts(makePR({ files: [
    file("package.json", '-    "react": "^18.0.0",\n+    "react": "^19.0.0",\n+    "zod": "^4.0.0",\n+  "version": "2.0.0",'),
    file("src/a.ts", "-process.env.OLD_KEY\n+process.env.OLD_KEY + process.env.NEW_KEY"),
    file("db/migrations/1.sql"),
  ] }));
  assert.deepEqual(alerts, ["Database migration: db/migrations/1.sql", "New packages: zod", "New environment variables: NEW_KEY"]);
});

test("breaking changes need a real statement", () => {
  const breaking = (over: object) => getAlerts(makePR({ files: [], ...over })).includes("Breaking change");
  assert.ok(breaking({ title: "feat(api)!: drop v1" }));
  assert.ok(breaking({ body: "## Breaking changes\nRemoves /v1" }));
  assert.ok(breaking({ body: "x\n\nBREAKING CHANGE: y" }));
  for (const body of ["## Breaking changes\nNone", "## Breaking changes\n- N/A.", "## Breaking changes\nNone\n\nCloses #31", "## Breaking changes\n\n## Next\nx", null]) {
    assert.ok(!breaking({ body }), String(body));
  }
});

test("an untouched PR template adds no alerts and only its one filled section", () => {
  const body = readFileSync(new URL("../templates/pull_request_template.md", import.meta.url), "utf8");
  assert.deepEqual(getAlerts(makePR({ body, files: [] })), []);
  assert.deepEqual(getLinkedIssues("Closes #12, fixes #3 and see #9. closes #12"), [12, 3]);
  assert.equal(descriptionBlocks(body).length, 2);
});

test("converts Markdown and keeps code intact", () => {
  const blocks = descriptionBlocks("## What\r\n- [x] done\n- **item**\n```ts\n# not a heading\n```\n## Empty\n");
  assert.deepEqual(blocks.map((b) => b.type), ["heading_3", "paragraph", "code"]);
  const text = JSON.stringify(blocks);
  assert.ok(text.includes("☑ done\\n• item") && text.includes("# not a heading") && text.includes("typescript"));
});

test("does not split emoji between text items", () => {
  const items = richText("a".repeat(1999) + "😀");
  assert.deepEqual(items.map((i) => i.text.content.length), [1999, 2]);
});

test("webhook signatures", () => {
  const good = `sha256=${createHmac("sha256", "s").update("body").digest("hex")}`;
  assert.ok(isValidSignature("body", good, "s"));
  for (const bad of [null, "", "sha256=abc", good.replace(/.$/, (c) => (c === "0" ? "1" : "0"))]) assert.ok(!isValidSignature("body", bad, "s"));
});
