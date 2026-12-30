// Turns a pull request into Notion content using fixed rules only (no AI).
//
// Free Notion workspaces have a lifetime block limit that deleting does not restore,
// so everything here is packed into as few blocks as possible.
import type { PRDetail, PRFile } from "./pr.ts";
import { calculateImpactScore } from "./impact.ts";

const MAX_TEXT = 2000; // Notion: characters per rich text item
const MAX_ITEMS = 100; // Notion: rich text items per block
const MAX_BODY_BLOCKS = 60;
const MAX_LISTED_FILES = 60;
const DIFF_FILES = 5;
const DIFF_LINES_PER_FILE = 30;
const DIFF_CHARS_PER_FILE = 4000;

export const FOOTER_MARKER = "Synced by Merge Notes";
/** Footer text used before the project was renamed. Existing pages still have it. */
export const OLD_FOOTER_MARKER = "Synced by Git-to-Notion";

export interface RichText {
  type: "text";
  text: { content: string; link?: { url: string } };
  annotations?: { bold?: boolean; code?: boolean };
}
export type Block = { object: "block"; type: string } & Record<string, unknown>;

/** Splits text into items Notion accepts, without cutting an emoji in half. */
export function richText(
  content: string,
  annotations?: RichText["annotations"],
  link?: string
): RichText[] {
  const items: RichText[] = [];
  for (let i = 0; i < content.length; ) {
    let end = Math.min(i + MAX_TEXT, content.length);
    const last = content.charCodeAt(end - 1);
    if (end < content.length && last >= 0xd800 && last <= 0xdbff) end--;
    items.push({
      type: "text",
      text: { content: content.slice(i, end), ...(link ? { link: { url: link } } : {}) },
      ...(annotations ? { annotations } : {}),
    });
    i = end;
  }
  return items;
}

function block(type: string, items: RichText[], extra: Record<string, unknown> = {}): Block {
  return { object: "block", type, [type]: { rich_text: items.slice(0, MAX_ITEMS), ...extra } };
}

// ---------- Tags ----------

const TYPE_TAGS: Record<string, string> = {
  fix: "🐛 Bug Fix",
  feat: "✨ Feature",
  refactor: "♻️ Refactor",
  docs: "📝 Docs",
  test: "🧪 Tests",
  perf: "⚡ Performance",
};

const TITLE_RULES: [RegExp, string][] = [
  [/\b(fix(e[sd])?|bug|hotfix)\b/, TYPE_TAGS.fix],
  [/\b(feature|add(s|ed)?|implement(s|ed)?)\b/, TYPE_TAGS.feat],
  [/\b(refactor(ed|ing)?|clean ?up|rewrite)\b/, TYPE_TAGS.refactor],
  [/\b(perf|performance|optimi[sz]e[sd]?|speed)\b/, TYPE_TAGS.perf],
];

export function getSmartTags(pr: PRDetail): string[] {
  const tags = new Set<string>();
  const title = pr.title.toLowerCase();
  const prefix = title.match(/^(\w+)(\([^)]*\))?!?:/)?.[1];

  if (prefix && TYPE_TAGS[prefix]) tags.add(TYPE_TAGS[prefix]);
  else if (!prefix) for (const [rule, tag] of TITLE_RULES) if (rule.test(title)) tags.add(tag);

  const areas = new Set(pr.files.map((f) => getArea(f.filename)));
  if (areas.has("Docs")) tags.add(TYPE_TAGS.docs);
  if (areas.has("Tests")) tags.add(TYPE_TAGS.test);

  const security = /(^|[^a-z])(auth|oauth|authentication|authorization|security)([^a-z]|$)/;
  if (security.test(title) || pr.files.some((f) => security.test(f.filename.toLowerCase()))) {
    tags.add("🔒 Security");
  }
  if (tags.size === 0) tags.add("🔧 Maintenance");
  return [...tags];
}

// ---------- Areas ----------

const AREA_RULES: [string, RegExp][] = [
  ["Tests", /(^|\/)(tests?|__tests__|e2e|specs?)\/|\.(test|spec)\.\w+$/],
  ["Docs", /(^|\/)docs?\/|\.mdx?$/],
  ["Database", /(^|\/)(migrations?|prisma|database|db|entities|models)\/|\.sql$/],
  ["CI & Deploy", /(^|\/)(\.github|deploy|terraform|k8s)\/|(^|\/)(dockerfile|docker-compose[^/]*)$|\.tf$/],
  ["API", /(^|\/)(api|controllers?|routes?|handlers?|server)\/|\.controller\.\w+$/],
  ["UI", /(^|\/)(components|pages|views|styles|app)\/|\.(tsx|jsx|css|scss|vue|svelte|html)$/],
  ["Config", /(^|\/)(\.env[^/]*|[^/]*\.config\.\w+|[^/]*\.(json|ya?ml|toml|lock))$/],
];

export function getArea(filename: string): string {
  const name = filename.toLowerCase();
  return AREA_RULES.find(([, rule]) => rule.test(name))?.[0] ?? "Other";
}

export function groupByArea(files: PRFile[]): [string, PRFile[]][] {
  const order = ["API", "UI", "Database", "Config", "CI & Deploy", "Tests", "Docs", "Other"];
  return order
    .map((area): [string, PRFile[]] => [area, files.filter((f) => getArea(f.filename) === area)])
    .filter(([, list]) => list.length > 0);
}

// ---------- Important changes ----------

function changedLines(file: PRFile, sign: "+" | "-"): string[] {
  return (file.patch || "")
    .split("\n")
    .filter((l) => l.startsWith(sign))
    .map((l) => l.slice(1));
}

/** Names found on added lines but not on removed lines, so edits and moves don't count as new. */
function newNames(files: PRFile[], find: (line: string, file: PRFile) => string[]): string[] {
  const collect = (sign: "+" | "-") =>
    new Set(files.flatMap((f) => changedLines(f, sign).flatMap((line) => find(line, f))));
  const removed = collect("-");
  return [...collect("+")].filter((name) => !removed.has(name));
}

function listNames(names: string[]): string {
  return names.length > 8 ? `${names.slice(0, 8).join(", ")} and ${names.length - 8} more` : names.join(", ");
}

export function getAlerts(pr: PRDetail): string[] {
  const alerts: string[] = [];

  // Only the first line counts: "None" is often followed by unrelated text such as "Closes #12".
  const section = getSection(pr.body, /^breaking( changes?)?\b/i).split("\n")[0];
  const declaresBreaking =
    /^\w+(\([^)]*\))?!:/.test(pr.title) ||
    /^BREAKING[ -]CHANGE:/m.test(pr.body || "") ||
    (section !== "" && !/^\W*(none|no|n\/?a|nothing)\b\W*$/i.test(section));
  if (declaresBreaking) alerts.push("Breaking change");

  const migrations = pr.files.filter((f) => /(^|\/)migrations?\/|\.sql$/i.test(f.filename));
  if (migrations.length) alerts.push(`Database migration: ${listNames(migrations.map((f) => f.filename))}`);

  const packages = newNames(
    pr.files.filter((f) => /(^|\/)package\.json$/.test(f.filename)),
    (line) => {
      const name = line.match(/^\s*"([^"]+)":\s*"(?:[\^~]|>=)?(?:\d+\.\d|workspace:|npm:|latest)/)?.[1];
      return name && !["version", "node", "npm"].includes(name) ? [name] : [];
    }
  );
  if (packages.length) alerts.push(`New packages: ${listNames(packages)}`);

  const envVars = newNames(pr.files, (line, file) => {
    if (/(^|\/)\.env[^/]*$/.test(file.filename)) return line.match(/^[A-Z][A-Z0-9_]*(?==)/) ?? [];
    return [...line.matchAll(/(?:process\.env|import\.meta\.env)\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[1]);
  });
  if (envVars.length) alerts.push(`New environment variables: ${listNames(envVars)}`);

  const api = pr.files.filter((f) => getArea(f.filename) === "API");
  if (api.length) alerts.push(`API files changed: ${listNames(api.map((f) => f.filename))}`);

  return alerts;
}

export function getLinkedIssues(body: string | null): number[] {
  const matches = (body || "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi);
  return [...new Set([...matches].map((m) => Number(m[1])))];
}

// ---------- Description ----------

type Part = { kind: "heading" | "text"; text: string } | { kind: "code"; text: string; language: string };

/** Splits a Markdown description into headings, code blocks and the text between them. */
function parseBody(body: string | null): Part[] {
  const parts: Part[] = [];
  let text: string[] = [];
  let code: { fence: string; language: string; lines: string[] } | null = null;
  const flush = () => {
    const joined = text.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (joined) parts.push({ kind: "text", text: joined });
    text = [];
  };

  for (const line of (body || "").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
    const fence = line.match(/^\s*(`{3,}|~{3,})\s*([\w+#-]*)/);
    if (code) {
      if (fence && !fence[2] && fence[1].startsWith(code.fence)) {
        parts.push({ kind: "code", text: code.lines.join("\n"), language: code.language });
        code = null;
      } else code.lines.push(line);
      continue;
    }
    if (fence) {
      flush();
      code = { fence: fence[1], language: fence[2].toLowerCase(), lines: [] };
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (heading) {
      flush();
      parts.push({ kind: "heading", text: heading[1] });
      continue;
    }
    text.push(
      line
        .replace(/^(\s*)[-*+]\s+\[ \]\s+/, "$1☐ ")
        .replace(/^(\s*)[-*+]\s+\[[xX]\]\s+/, "$1☑ ")
        .replace(/^(\s*)[-*+]\s+/, "$1• ")
        .replace(/\*\*(.+?)\*\*/g, "$1")
    );
  }
  if (code) parts.push({ kind: "code", text: code.lines.join("\n"), language: code.language });
  flush();

  // Drop template headings nobody filled in.
  return parts.filter((p, i) => p.kind !== "heading" || (parts[i + 1] && parts[i + 1].kind !== "heading"));
}

function getSection(body: string | null, name: RegExp): string {
  const parts = parseBody(body);
  const start = parts.findIndex((p) => p.kind === "heading" && name.test(p.text));
  if (start === -1) return "";
  const rest = parts.slice(start + 1);
  const end = rest.findIndex((p) => p.kind === "heading");
  return (end === -1 ? rest : rest.slice(0, end)).map((p) => p.text).join("\n");
}

// Notion rejects unknown languages, so anything not listed becomes plain text.
const LANGUAGES: Record<string, string> = {
  js: "javascript", jsx: "javascript", javascript: "javascript",
  ts: "typescript", tsx: "typescript", typescript: "typescript",
  sh: "shell", shell: "shell", bash: "bash", powershell: "powershell",
  py: "python", python: "python", rb: "ruby", ruby: "ruby", go: "go", rust: "rust",
  java: "java", php: "php", sql: "sql", json: "json", yml: "yaml", yaml: "yaml",
  html: "html", css: "css", scss: "scss", diff: "diff", graphql: "graphql", markdown: "markdown", md: "markdown",
};

export function descriptionBlocks(body: string | null): Block[] {
  const parts = parseBody(body);
  if (parts.length === 0) return [block("paragraph", richText("No description provided."))];

  const blocks = parts.slice(0, MAX_BODY_BLOCKS).map((p) => {
    if (p.kind === "heading") return block("heading_3", richText(p.text));
    if (p.kind === "code") return block("code", richText(p.text), { language: LANGUAGES[p.language] ?? "plain text" });
    return block("paragraph", richText(p.text));
  });
  if (parts.length > MAX_BODY_BLOCKS) {
    blocks.push(block("paragraph", richText("Description shortened. See the full text on GitHub.")));
  }
  return blocks;
}

// ---------- Files and diff ----------

function filesBlock(pr: PRDetail): Block {
  const listed = pr.files.slice(0, MAX_LISTED_FILES);
  const items = groupByArea(listed).flatMap(([area, files], i) => [
    ...richText(`${i ? "\n\n" : ""}${area}\n`, { bold: true }),
    ...richText(files.map((f) => `${f.status}  ${f.filename}  (+${f.additions} / -${f.deletions})`).join("\n")),
  ]);
  const hidden = Math.max(pr.changed_files, pr.files.length) - listed.length;
  if (hidden > 0) items.push(...richText(`\n\n…and ${hidden} more files`));
  return block("paragraph", items.length ? items : richText("No files changed."));
}

function diffBlock(files: PRFile[]): Block | null {
  const text = files
    .filter((f) => f.patch)
    .slice(0, DIFF_FILES)
    .map((f) => {
      const lines = f.patch!.split("\n");
      let shown = lines.slice(0, DIFF_LINES_PER_FILE).join("\n");
      const cut = lines.length > DIFF_LINES_PER_FILE || shown.length > DIFF_CHARS_PER_FILE;
      shown = shown.slice(0, DIFF_CHARS_PER_FILE);
      return `=== ${f.filename} ===\n${shown}${cut ? "\n… (shortened)" : ""}`;
    })
    .join("\n\n");
  return text ? block("code", richText(text), { language: "diff" }) : null;
}

// ---------- Page ----------

export function buildBlocks(pr: PRDetail, repoFullName: string): Block[] {
  const impact = calculateImpactScore(pr);
  const alerts = getAlerts(pr);
  const issues = getLinkedIssues(pr.body);
  const day = (iso: string) => iso.slice(0, 10);

  const overview = [
    ...richText(`${impact.level} impact (${impact.score}/100)`, { bold: true }),
    ...richText(`\n@${pr.user.login}: `),
    ...richText(pr.head.ref, { code: true }),
    ...richText(" → "),
    ...richText(pr.base.ref, { code: true }),
    ...richText(`\nOpened ${day(pr.created_at)}${pr.merged_at ? `, merged ${day(pr.merged_at)}` : ""}`),
    ...(pr.approvers?.length ? richText(`\nApproved by ${pr.approvers.map((a) => `@${a}`).join(", ")}`) : []),
    ...(issues.length ? richText("\nLinked issues: ") : []),
    ...issues.flatMap((n, i) => [
      ...(i ? richText(", ") : []),
      ...richText(`#${n}`, undefined, `https://github.com/${repoFullName}/issues/${n}`),
    ]),
  ];
  const diff = diffBlock(pr.files);

  return [
    block("callout", overview, { icon: { type: "emoji", emoji: "📊" }, color: "blue_background" }),
    ...(alerts.length
      ? [
          block(
            "callout",
            [...richText("Check before release\n", { bold: true }), ...richText(alerts.map((a) => `• ${a}`).join("\n"))],
            { icon: { type: "emoji", emoji: "⚠️" }, color: "orange_background" }
          ),
        ]
      : []),
    block("heading_2", richText("Description")),
    ...descriptionBlocks(pr.body),
    block("heading_2", richText("Files changed")),
    filesBlock(pr),
    ...(diff ? [diff] : []),
    block("paragraph", [
      ...richText(`View PR #${pr.number} on GitHub`, undefined, pr.html_url),
      ...richText(`  |  ${FOOTER_MARKER}. Add your own notes below this line.`),
    ]),
  ];
}
