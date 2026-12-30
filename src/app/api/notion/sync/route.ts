import { NextRequest, NextResponse } from "next/server";
import { normalizeDatabaseId, NotionError, syncPRToNotion } from "@/lib/notion";
import type { PRDetail } from "@/lib/github";

export async function POST(req: NextRequest) {
  try {
    const { notionToken, databaseId, pr, repoFullName } = await req.json();
    if (!notionToken || !databaseId || !pr || !repoFullName) {
      return NextResponse.json({ error: "Missing required params for sync" }, { status: 400 });
    }
    if (!normalizeDatabaseId(databaseId)) {
      return NextResponse.json(
        { error: `'${databaseId}' is not a Notion database ID or URL. Please select a valid database in Settings.` },
        { status: 400 }
      );
    }
    return NextResponse.json(await syncPRToNotion(notionToken, databaseId, pr as PRDetail, repoFullName));
  } catch (error) {
    console.error("Sync error:", error);
    const message = error instanceof Error ? error.message : "Failed to sync to Notion";
    return NextResponse.json({ error: message }, { status: error instanceof NotionError ? error.status : 500 });
  }
}
