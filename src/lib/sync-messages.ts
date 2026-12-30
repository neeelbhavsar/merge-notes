import type { SyncResult } from "./notion-sync";

export const SYNC_MESSAGES: Record<SyncResult["action"], string> = {
  created: "Created a new page in Notion.",
  updated: "Updated the existing Notion page.",
  unchanged: "The Notion page is already up to date.",
};
