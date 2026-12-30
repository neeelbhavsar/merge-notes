export { listSyncedPRs, normalizeDatabaseId, NotionError, syncPRToNotion } from "./notion-sync.ts";

export async function validateNotionToken(token: string) {
  const res = await fetch("https://api.notion.com/v1/users/me", {
    headers: {
      "Authorization": `Bearer ${token}`,
      "Notion-Version": "2022-06-28"
    }
  });
  if (!res.ok) throw new Error("Invalid Notion token");
  return await res.json();
}

export async function searchDatabases(token: string, query?: string) {
  const res = await fetch("https://api.notion.com/v1/search", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Notion-Version": "2022-06-28"
    },
    body: JSON.stringify({
      query: query || "",
      filter: { value: "database", property: "object" }
    })
  });
  if (!res.ok) throw new Error("Failed to search databases");
  const data = await res.json();
  return data.results.filter((r: any) => r.object === "database");
}

export async function createNotionDatabase(notionToken: string, parentPageId: string) {
  const payload = {
    parent: { type: "page_id", page_id: parentPageId },
    icon: { type: "emoji", emoji: "🔗" },
    title: [{ type: "text", text: { content: "Merge Notes PR Docs" } }],
    properties: {
      "Name": { title: {} },
      "PR Number": { number: {} },
      "Repository": { rich_text: {} },
      "Author": { rich_text: {} },
      "Status": { select: { options: [{ name: "Open", color: "blue" }, { name: "Merged", color: "green" }, { name: "Closed", color: "red" }] } },
      "Files Changed": { number: {} },
      "Lines Added": { number: {} },
      "Lines Removed": { number: {} },
      "GitHub URL": { url: {} },
      "Tags": { multi_select: { options: [] } },
      "Opened At": { date: {} },
      "Merged At": { date: {} },
    },
  };

  const res = await fetch("https://api.notion.com/v1/databases", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${notionToken}`,
      "Content-Type": "application/json",
      "Notion-Version": "2022-06-28"
    },
    body: JSON.stringify(payload)
  });
  
  const db = await res.json();
  if (!res.ok) throw new Error(`Failed to create db: ${db.message}`);
  return db;
}
