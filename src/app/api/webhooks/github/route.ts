import { NextRequest, NextResponse } from "next/server";
import { isValidSignature } from "@/lib/webhook";

// Placeholder: verifies and logs merge events but does not sync.
// Automatic sync is done by the GitHub Action (see action.yml).
export async function POST(req: NextRequest) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "GITHUB_WEBHOOK_SECRET is not set" }, { status: 503 });
  }

  const body = await req.text();
  if (!isValidSignature(body, req.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  if (payload.action === "closed" && payload.pull_request?.merged) {
    console.log(`Merge event for PR #${payload.pull_request.number} in ${payload.repository?.full_name}`);
  }
  return NextResponse.json({ received: true });
}
