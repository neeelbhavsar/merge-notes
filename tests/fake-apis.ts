// In-memory GitHub and Notion that enforce the limits we depend on. Replaces global fetch.
import type { PRDetail } from "../src/lib/pr.ts";

export const DB = "0123456789abcdef0123456789abcdef";

export function makePR(over: Partial<PRDetail> = {}): PRDetail {
  return {
    number: 1, title: "feat: add login", body: "Adds login", state: "closed",
    created_at: "2026-01-01T00:00:00Z", merged_at: "2026-01-02T00:00:00Z", closed_at: "2026-01-02T00:00:00Z",
    user: { login: "dev", avatar_url: "", html_url: "" }, html_url: "https://github.com/o/r/pull/1",
    base: { ref: "main" }, head: { ref: "login" }, additions: 5, deletions: 1, changed_files: 1, labels: [],
    files: [{ filename: "src/login.ts", status: "modified", additions: 5, deletions: 1, changes: 6, patch: "@@ -1 +1 @@\n-a\n+b" }],
    ...over,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function installFakes(github: { pr?: any; files?: any[]; reviews?: any[] } = {}) {
  let next = 0;
  const pages: any[] = [];
  const columns: Record<string, { type: string }> = { Title: { type: "title" } };
  const calls: string[] = [];
  const failures: Response[] = [];
  const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  const plain = (props: any) =>
    Object.fromEntries(Object.entries<any>(props).map(([k, v]) => [
      k, v.rich_text ? { rich_text: v.rich_text.map((t: any) => ({ plain_text: t.text.content })) } : v,
    ]));
  const store = (b: any) => ({
    ...b, id: `block-${++next}`,
    [b.type]: { ...b[b.type], rich_text: b[b.type].rich_text.map((t: any) => ({ ...t, plain_text: t.text.content })) },
  });
  const tooBig = (value: any): boolean =>
    Array.isArray(value) ? value.length > 100 || value.some(tooBig)
      : value && typeof value === "object" ? (value.content?.length ?? 0) > 2000 || Object.values(value).some(tooBig)
        : false;

  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : {};
    calls.push(`${method} ${url.pathname}`);
    if (url.hostname === "api.github.com") {
      const page = Number(url.searchParams.get("page"));
      const list = url.pathname.endsWith("/files") ? github.files : url.pathname.endsWith("/reviews") ? github.reviews : null;
      if (list) return json(list.slice((page - 1) * 100, page * 100));
      return github.pr ? json(github.pr) : json({ message: "Not Found" }, 404);
    }
    if (failures.length) return failures.shift()!;
    if (tooBig(body)) return json({ code: "validation_error", message: "too big" }, 400);

    const [, , kind, id, sub] = url.pathname.split("/");
    if (kind === "databases" && sub === "query") {
      const rules: any[] = body.filter.and ?? [body.filter];
      if (!columns["PR Number"] || !columns["Repository"]) return json({ message: "unknown property" }, 400);
      const found = pages.filter((p) => rules.every((r) => r.number
        ? p.properties[r.property].number === r.number.equals
        : p.properties[r.property].rich_text[0].plain_text === r.rich_text.equals));
      const from = Number(body.start_cursor ?? 0);
      const more = found.length > from + body.page_size;
      return json({ results: found.slice(from, from + body.page_size), has_more: more, next_cursor: more ? String(from + body.page_size) : null });
    }
    if (kind === "databases") {
      for (const [k, v] of Object.entries<any>(body.properties ?? {})) columns[k] = { type: Object.keys(v)[0] };
      return json({ id, properties: columns });
    }
    if (kind === "pages" && method === "POST") {
      const page = { id: `page-${++next}`, url: "https://notion/p", properties: plain(body.properties), children: body.children.map(store) };
      pages.push(page);
      return json(page);
    }
    const page = pages.find((p) => p.id === id);
    if (kind === "pages") {
      Object.assign(page.properties, plain(body.properties));
      return json(page);
    }
    if (method === "DELETE") {
      const owner = pages.find((p) => p.children.some((b: any) => b.id === id));
      owner.children = owner.children.filter((b: any) => b.id !== id);
      return json({});
    }
    if (method === "PATCH") {
      const added = body.children.map(store);
      const at = body.after ? page.children.findIndex((b: any) => b.id === body.after) + 1 : page.children.length;
      page.children.splice(at, 0, ...added);
      return json({ results: added });
    }
    const start = Number(url.searchParams.get("start_cursor") ?? 0);
    const more = page.children.length > start + 100;
    return json({ results: page.children.slice(start, start + 100), has_more: more, next_cursor: more ? String(start + 100) : null });
  }) as typeof fetch;

  const texts = (page: any): string[] =>
    page.children.map((b: any) => b[b.type].rich_text.map((t: any) => t.plain_text).join(""));
  const addNote = (page: any, text: string, at = page.children.length) =>
    page.children.splice(at, 0, store({ type: "paragraph", paragraph: { rich_text: [{ text: { content: text } }] } }));
  return { pages, columns, calls, failures, texts, addNote, json };
}
