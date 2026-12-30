import { NextRequest, NextResponse } from "next/server";
import { getBearerToken } from "@/lib/auth";
import { listSyncedPRs, NotionError } from "@/lib/notion";

/** Lists the PRs of one repository that already have a Notion page. */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = getBearerToken(req);
  const databaseId = searchParams.get("databaseId");
  const repo = searchParams.get("repo");

  if (!token || !databaseId || !repo) {
    return NextResponse.json({ error: "Missing required params: token, databaseId, repo" }, { status: 400 });
  }

  try {
    return NextResponse.json({ synced: await listSyncedPRs(token, databaseId, repo) });
  } catch (error) {
    console.error("Status error:", error);
    const message = error instanceof Error ? error.message : "Failed to check Notion";
    return NextResponse.json({ error: message }, { status: error instanceof NotionError ? error.status : 502 });
  }
}
