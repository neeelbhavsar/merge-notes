// Dependency-free so the GitHub Action can run it with plain Node (no npm install).

export interface PRFile {
  filename: string;
  status: "added" | "modified" | "removed" | "renamed" | "copied" | "changed" | "unchanged";
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  previous_filename?: string;
}

export interface PRDetail {
  number: number;
  title: string;
  body: string | null;
  state: string;
  created_at: string;
  merged_at: string | null;
  closed_at: string | null;
  user: { login: string; avatar_url: string; html_url: string };
  html_url: string;
  base: { ref: string };
  head: { ref: string };
  additions: number;
  deletions: number;
  changed_files: number;
  files: PRFile[];
  labels: { name: string; color: string }[];
  /** Logins of people who approved the PR. */
  approvers?: string[];
}

interface RawReview {
  state: string;
  user: { login: string } | null;
}

async function githubGet<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "merge-notes",
    },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(`GitHub request failed (${res.status}): ${data.message || res.statusText}`);
  }
  return (await res.json()) as T;
}

async function githubGetAll<T>(token: string, path: string): Promise<T[]> {
  const all: T[] = [];
  // GitHub returns at most 3,000 files for a PR, i.e. 30 pages of 100.
  for (let page = 1; page <= 30; page++) {
    const batch = await githubGet<T[]>(token, `${path}?per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export async function fetchPRDetail(
  token: string,
  owner: string,
  repo: string,
  prNumber: number
): Promise<PRDetail> {
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}`;
  const [pr, files, reviews] = await Promise.all([
    githubGet<Omit<PRDetail, "files" | "user"> & { user: PRDetail["user"] | null }>(token, base),
    githubGetAll<PRFile>(token, `${base}/files`),
    githubGetAll<RawReview>(token, `${base}/reviews`),
  ]);

  // Deleted GitHub accounts come back as null; GitHub itself shows them as "ghost".
  const user = pr.user ?? { login: "ghost", avatar_url: "", html_url: "https://github.com/ghost" };

  return {
    number: pr.number,
    title: pr.title,
    body: pr.body,
    state: pr.state,
    created_at: pr.created_at,
    merged_at: pr.merged_at,
    closed_at: pr.closed_at,
    user: { login: user.login, avatar_url: user.avatar_url, html_url: user.html_url },
    html_url: pr.html_url,
    base: { ref: pr.base.ref },
    head: { ref: pr.head.ref },
    additions: pr.additions,
    deletions: pr.deletions,
    changed_files: pr.changed_files,
    files,
    labels: pr.labels.map((l) => ({ name: l.name, color: l.color })),
    approvers: [
      ...new Set(reviews.filter((r) => r.state === "APPROVED" && r.user).map((r) => r.user!.login)),
    ],
  };
}
