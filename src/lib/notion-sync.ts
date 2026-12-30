// Creates or updates the Notion page for a pull request.
// Dependency-free so the GitHub Action can run it with plain Node (no npm install).
import { createHash } from "node:crypto";
import type { PRDetail } from "./pr.ts";
import { calculateImpactScore, type ImpactLevel } from "./impact.ts";
import { buildBlocks, FOOTER_MARKER, getSmartTags, OLD_FOOTER_MARKER, richText, type Block } from "./pr-docs.ts";

const MAX_CHILDREN = 100; // Notion: blocks per request
const MAX_ATTEMPTS = 5;

// Remembers what we wrote, so unchanged pages are left alone and only our own blocks are replaced.
const STATE_PROP = "Sync State";

const REQUIRED_PROPS: Record<string, Record<string, unknown>> = {
  "PR Number": { number: {} },
  "Repository": { rich_text: {} },
  "Author": { rich_text: {} },
  "Status": { select: { options: [{ name: "Open", color: "blue" }, { name: "Merged", color: "green" }, { name: "Closed", color: "red" }] } },
  "Impact": { select: { options: [{ name: "LOW", color: "green" }, { name: "MEDIUM", color: "yellow" }, { name: "HIGH", color: "orange" }, { name: "CRITICAL", color: "red" }] } },
  "Files Changed": { number: {} },
  "Lines Added": { number: {} },
  "Lines Removed": { number: {} },
  "GitHub URL": { url: {} },
  "Tags": { multi_select: { options: [] } },
  "Opened At": { date: {} },
  "Merged At": { date: {} },
  [STATE_PROP]: { rich_text: {} },
};

interface NotionErrorBody {
  code?: string;
  message?: string;
  additional_data?: { block_limit?: string };
}
interface Database {
  properties?: Record<string, { type: string }>;
  data_sources?: { id: string }[];
}
interface NotionPage {
  id: string;
  url: string;
  properties: Record<
    string,
    { rich_text?: { plain_text: string }[]; number?: number | null; select?: { name: string } | null }
  >;
}
interface NotionBlock {
  id: string;
  type: string;
  paragraph?: { rich_text: { plain_text: string }[] };
}
interface List<T> {
  results: T[];
  has_more?: boolean;
  next_cursor?: string | null;
}

export class NotionError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function notionRequest<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Notion-Version": "2022-06-28",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (res.ok) return (await res.json()) as T;

    // 429 and 529 mean the request was refused, so repeating it cannot write twice.
    if ((res.status === 429 || res.status === 529) && attempt < MAX_ATTEMPTS) {
      const header = res.headers.get("retry-after");
      const seconds = header === null || Number.isNaN(Number(header)) ? 2 ** attempt : Number(header);
      await new Promise((resolve) => setTimeout(resolve, Math.min(seconds, 60) * 1000));
      continue;
    }

    const error = (await res.json().catch(() => ({}))) as NotionErrorBody;
    const message = error.additional_data?.block_limit
      ? "This Notion workspace has used all of its free blocks, so no new content can be added."
      : error.message || res.statusText;
    throw new NotionError(message, res.status, error.code);
  }
}

/** Accepts a database ID (with or without hyphens) or a full Notion URL. Returns null if there is none. */
export function normalizeDatabaseId(input: string): string | null {
  // "?v=" in a URL is the ID of the view, not the database, so only the path is used.
  const path = input.trim().split(/[?#]/)[0].replace(/\/+$/, "");
  const last = path.split("/").pop() || "";
  const match = last.match(/(?:^|-)([0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i);
  if (!match) return null;
  const hex = match[1].replace(/-/g, "").toLowerCase();
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

async function findPRPage(
  token: string,
  databaseId: string,
  repoFullName: string,
  prNumber: number
): Promise<NotionPage | null> {
  const found = await notionRequest<List<NotionPage>>(token, "POST", `databases/${databaseId}/query`, {
    page_size: 1,
    filter: {
      and: [
        { property: "PR Number", number: { equals: prNumber } },
        { property: "Repository", rich_text: { equals: repoFullName } },
      ],
    },
  });
  return found.results[0] ?? null;
}

async function getDatabase(token: string, databaseId: string): Promise<Database> {
  try {
    return await notionRequest<Database>(token, "GET", `databases/${databaseId}`);
  } catch (error) {
    if (error instanceof NotionError && error.code === "object_not_found") {
      throw new NotionError(
        `Could not find database ${databaseId}. Make sure it is shared with your integration.`,
        404,
        error.code
      );
    }
    throw error;
  }
}

/** Finds the real database and its columns. */
async function resolveDatabase(token: string, inputId: string) {
  let databaseId = inputId;
  let db = await getDatabase(token, databaseId);
  // A linked view has no properties of its own and points at the real database.
  if (!db.properties && db.data_sources?.length) {
    databaseId = db.data_sources[0].id;
    db = await getDatabase(token, databaseId);
  }
  const existing = db.properties;
  if (!existing) throw new Error("Could not read the columns of this Notion database.");
  return { databaseId, existing };
}

export interface SyncedPR {
  number: number;
  url: string;
  impact: ImpactLevel | null;
}

/** Every PR of one repository that already has a page in the database. */
export async function listSyncedPRs(token: string, databaseIdInput: string, repoFullName: string): Promise<SyncedPR[]> {
  const inputId = normalizeDatabaseId(databaseIdInput);
  if (!inputId) throw new NotionError("That is not a valid Notion database ID or URL.", 400);
  const { databaseId, existing } = await resolveDatabase(token, inputId);
  // The columns are added by the first sync, so without them nothing is synced yet.
  if (!existing["PR Number"] || !existing["Repository"]) return [];

  const synced: SyncedPR[] = [];
  let cursor: string | null | undefined;
  do {
    const found: List<NotionPage> = await notionRequest(token, "POST", `databases/${databaseId}/query`, {
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
      filter: { property: "Repository", rich_text: { equals: repoFullName } },
    });
    for (const page of found.results) {
      const number = page.properties["PR Number"]?.number;
      if (!number) continue;
      const impact = page.properties["Impact"]?.select?.name;
      synced.push({ number, url: page.url, impact: (impact as ImpactLevel | undefined) ?? null });
    }
    cursor = found.has_more ? found.next_cursor : null;
  } while (cursor);
  return synced;
}

/** Adds missing columns and returns the database ID and title column. */
async function prepareDatabase(token: string, inputId: string) {
  const { databaseId, existing } = await resolveDatabase(token, inputId);

  const missing: Record<string, unknown> = {};
  for (const [name, config] of Object.entries(REQUIRED_PROPS)) {
    const wanted = Object.keys(config)[0];
    if (!existing[name]) missing[name] = config;
    else if (existing[name].type !== wanted) {
      throw new Error(
        `The Notion column "${name}" has type "${existing[name].type}" but must be "${wanted}". Rename or change it, then sync again.`
      );
    }
  }
  if (Object.keys(missing).length) {
    await notionRequest(token, "PATCH", `databases/${databaseId}`, { properties: missing });
  }

  const titleProp = Object.entries(existing).find(([, p]) => p.type === "title")?.[0] ?? "Name";
  return { databaseId, titleProp };
}

function pageProperties(pr: PRDetail, repoFullName: string, titleProp: string) {
  return {
    [titleProp]: { title: richText(`[#${pr.number}] ${pr.title}`) },
    "PR Number": { number: pr.number },
    "Repository": { rich_text: richText(repoFullName) },
    "Author": { rich_text: richText(pr.user.login) },
    "Status": { select: { name: pr.merged_at ? "Merged" : pr.state === "open" ? "Open" : "Closed" } },
    "Impact": { select: { name: calculateImpactScore(pr).level } },
    "Files Changed": { number: pr.changed_files },
    "Lines Added": { number: pr.additions },
    "Lines Removed": { number: pr.deletions },
    "GitHub URL": { url: pr.html_url },
    "Tags": { multi_select: getSmartTags(pr).map((name) => ({ name })) },
    "Opened At": { date: { start: pr.created_at } },
    "Merged At": { date: pr.merged_at ? { start: pr.merged_at } : null },
  };
}

async function listChildren(token: string, pageId: string): Promise<NotionBlock[]> {
  const all: NotionBlock[] = [];
  let cursor: string | null | undefined;
  do {
    const query = `page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ""}`;
    const page = await notionRequest<List<NotionBlock>>(token, "GET", `blocks/${pageId}/children?${query}`);
    all.push(...page.results);
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return all;
}

async function appendBlocks(token: string, pageId: string, blocks: Block[], after?: string): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < blocks.length; i += MAX_CHILDREN) {
    const batch = blocks.slice(i, i + MAX_CHILDREN);
    const res = await notionRequest<List<NotionBlock>>(token, "PATCH", `blocks/${pageId}/children`, {
      children: batch,
      ...(after ? { after } : {}),
    });
    // With "after", Notion may also return the blocks that follow the new ones.
    const added = res.results.slice(0, batch.length).map((b) => b.id);
    ids.push(...added);
    if (after) after = added[added.length - 1];
  }
  return ids;
}

const hashBlocks = (blocks: Block[]) => createHash("sha256").update(JSON.stringify(blocks)).digest("hex").slice(0, 16);

function saveState(token: string, pageId: string, hash: string, ids: string[]) {
  const value = `${hash}:${ids.map((id) => id.replace(/-/g, "")).join(",")}`;
  return notionRequest(token, "PATCH", `pages/${pageId}`, {
    properties: { [STATE_PROP]: { rich_text: richText(value) } },
  });
}

/** Blocks we wrote earlier. Anything a person added is never included. */
function findOwnBlocks(children: NotionBlock[], savedIds: string[]): NotionBlock[] {
  if (savedIds.length) {
    const saved = new Set(savedIds);
    return children.filter((b) => saved.has(b.id.replace(/-/g, "")));
  }
  // Pages made before Sync State existed: our content runs from the top to the footer.
  const footer = children.findIndex(
    (b) =>
      b.type === "paragraph" &&
      b.paragraph?.rich_text.some(
        (t) => t.plain_text.includes(FOOTER_MARKER) || t.plain_text.includes(OLD_FOOTER_MARKER)
      )
  );
  return children.slice(0, footer + 1);
}

export interface SyncResult {
  id: string;
  url: string;
  action: "created" | "updated" | "unchanged";
  impact: ImpactLevel;
}

export async function syncPRToNotion(
  token: string,
  databaseIdInput: string,
  pr: PRDetail,
  repoFullName: string
): Promise<SyncResult> {
  const inputId = normalizeDatabaseId(databaseIdInput);
  if (!inputId) throw new NotionError("That is not a valid Notion database ID or URL.", 400);

  const { databaseId, titleProp } = await prepareDatabase(token, inputId);
  const existing = await findPRPage(token, databaseId, repoFullName, pr.number);
  const properties = pageProperties(pr, repoFullName, titleProp);
  const icon = { type: "emoji", emoji: pr.merged_at ? "✅" : "🔄" };
  const blocks = buildBlocks(pr, repoFullName);
  const hash = hashBlocks(blocks);
  const impact = calculateImpactScore(pr).level;

  if (!existing) {
    const page = await notionRequest<NotionPage>(token, "POST", "pages", {
      parent: { database_id: databaseId },
      icon,
      properties,
      children: blocks.slice(0, MAX_CHILDREN),
    });
    if (blocks.length > MAX_CHILDREN) await appendBlocks(token, page.id, blocks.slice(MAX_CHILDREN));
    const ids = (await listChildren(token, page.id)).map((b) => b.id);
    await saveState(token, page.id, hash, ids);
    return { id: page.id, url: page.url, action: "created", impact };
  }

  await notionRequest(token, "PATCH", `pages/${existing.id}`, { icon, properties });

  const state = existing.properties[STATE_PROP]?.rich_text?.map((t) => t.plain_text).join("") ?? "";
  const [oldHash, oldIds = ""] = state.split(":");
  if (oldHash === hash) return { id: existing.id, url: existing.url, action: "unchanged", impact };

  // Add the new content before removing the old, so a failure never leaves the page empty.
  const own = findOwnBlocks(await listChildren(token, existing.id), oldIds.split(",").filter(Boolean));
  const newIds = await appendBlocks(token, existing.id, blocks, own[own.length - 1]?.id);
  await saveState(token, existing.id, hash, newIds);
  for (const old of own) await notionRequest(token, "DELETE", `blocks/${old.id}`);
  return { id: existing.id, url: existing.url, action: "updated", impact };
}
