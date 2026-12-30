// Entry point of the GitHub Action. Can also be run by hand with the same environment variables.
import { appendFileSync } from "node:fs";
import { fetchPRDetail } from "../src/lib/pr.ts";
import { syncPRToNotion } from "../src/lib/notion-sync.ts";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing. Check the workflow inputs and repository secrets.`);
  return value;
}

try {
  const notionToken = required("NOTION_TOKEN");
  const databaseId = required("NOTION_DATABASE_ID");
  const githubToken = required("GITHUB_TOKEN");
  const repoFullName = required("GITHUB_REPOSITORY");
  const prNumber = Number(required("PR_NUMBER"));
  if (!Number.isInteger(prNumber) || prNumber < 1) throw new Error("PR_NUMBER must be a positive whole number.");

  const [owner, repo] = repoFullName.split("/");
  const pr = await fetchPRDetail(githubToken, owner, repo, prNumber);
  const result = await syncPRToNotion(notionToken, databaseId, pr, repoFullName);

  console.log(`PR #${prNumber}: ${result.action} ${result.url}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `PR #${prNumber}: [Notion page](${result.url}) ${result.action}\n`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  // Workflow commands are single-line, so line breaks must be escaped.
  console.log(`::error::${message.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`);
  process.exitCode = 1;
}
