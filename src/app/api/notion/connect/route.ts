import { NextRequest, NextResponse } from "next/server";
import { validateNotionToken, searchDatabases } from "@/lib/notion";

export async function POST(req: NextRequest) {
  try {
    const { token } = await req.json();
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });
    const user = await validateNotionToken(token);
    const databases = await searchDatabases(token);
    return NextResponse.json({ user, databases });
  } catch (error: any) {
    return NextResponse.json({ 
      error: error.message || "Invalid Notion token or network error",
      code: error.code
    }, { status: error.status || 401 });
  }
}
