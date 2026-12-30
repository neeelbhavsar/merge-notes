import { NextRequest, NextResponse } from "next/server";
import { getBearerToken } from "@/lib/auth";
import { fetchPRs } from "@/lib/github";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = getBearerToken(req);
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");
  const state = (searchParams.get("state") || "all") as "open" | "closed" | "all";

  const page = Number(searchParams.get("page") || 1);

  if (!token || !owner || !repo || !Number.isInteger(page) || page < 1) {
    return NextResponse.json({ error: "Missing or invalid params: token, owner, repo, page" }, { status: 400 });
  }
  try {
    return NextResponse.json(await fetchPRs(token, owner, repo, state, page));
  } catch (error) {
    console.error("PR list error:", error);
    return NextResponse.json({ error: "Failed to fetch PRs" }, { status: 500 });
  }
}
