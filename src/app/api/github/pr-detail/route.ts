import { NextRequest, NextResponse } from "next/server";
import { getBearerToken } from "@/lib/auth";
import { fetchPRDetail } from "@/lib/github";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = getBearerToken(req);
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");
  const prNumber = searchParams.get("pr");

  if (!token || !owner || !repo || !prNumber) {
    return NextResponse.json({ error: "Missing required params" }, { status: 400 });
  }
  try {
    const pr = await fetchPRDetail(token, owner, repo, parseInt(prNumber));
    return NextResponse.json({ pr });
  } catch (error) {
    console.error("PR detail error:", error);
    return NextResponse.json({ error: "Failed to fetch PR detail" }, { status: 500 });
  }
}
