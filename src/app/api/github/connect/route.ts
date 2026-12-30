import { NextRequest, NextResponse } from "next/server";
import { fetchUserInfo, fetchRepos } from "@/lib/github";

export async function POST(req: NextRequest) {
  try {
    const { token } = await req.json();
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });
    const user = await fetchUserInfo(token);
    const repos = await fetchRepos(token);
    return NextResponse.json({ user, repos });
  } catch {
    return NextResponse.json({ error: "Invalid GitHub token or network error" }, { status: 401 });
  }
}
