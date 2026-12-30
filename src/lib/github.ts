import { Octokit } from "@octokit/rest";

export { fetchPRDetail } from "./pr.ts";
export type { PRDetail, PRFile } from "./pr.ts";

export function getOctokit(token: string) {
  return new Octokit({ auth: token });
}

export async function fetchRepos(token: string) {
  const octokit = getOctokit(token);
  const { data } = await octokit.rest.repos.listForAuthenticatedUser({
    sort: "updated",
    per_page: 50,
    type: "all",
  });
  return data.map((r) => ({
    id: r.id,
    full_name: r.full_name,
    owner: r.owner.login,
    name: r.name,
    private: r.private,
    description: r.description,
    stargazers_count: r.stargazers_count,
    updated_at: r.updated_at,
    language: r.language,
  }));
}

const PRS_PER_PAGE = 100;

export async function fetchPRs(
  token: string,
  owner: string,
  repo: string,
  state: "open" | "closed" | "all" = "all",
  page = 1
) {
  const octokit = getOctokit(token);
  const { data } = await octokit.rest.pulls.list({
    owner,
    repo,
    state,
    per_page: PRS_PER_PAGE,
    page,
    sort: "updated",
    direction: "desc", // GitHub sorts oldest first when sorting by "updated"
  });
  return { prs: data, hasMore: data.length === PRS_PER_PAGE };
}

export async function fetchUserInfo(token: string) {
  const octokit = getOctokit(token);
  const { data } = await octokit.rest.users.getAuthenticated();
  return { login: data.login, name: data.name, avatar_url: data.avatar_url };
}
