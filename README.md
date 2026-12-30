<div align="center">

# 📝 Merge Notes

**Turn every GitHub pull request into a clean Notion page.**

Free, rule-based, and no AI. Your code goes only to your own Notion.

[![License: MIT](https://img.shields.io/badge/License-MIT-6c63ff.svg)](LICENSE)
![Node 24](https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![No AI](https://img.shields.io/badge/AI-none-00c2a8)

[Automatic sync](#-automatic-sync) · [Web app](#-web-app) · [What you get](#-what-you-get) · [FAQ](#-faq)

<img src="docs/dashboard.png" alt="Merge Notes dashboard listing pull requests, with their Notion status and impact scores" width="900">

</div>

## 💡 Why Merge Notes?

Pull requests explain what changed and why, but few people go back to read them. Merge Notes copies that knowledge into a Notion database your whole team can search, filter and add notes to.

```mermaid
flowchart LR
    A[Merge a PR] --> B[Merge Notes]
    B --> C[Notion page]
    C --> D[Search, filter, add notes]
```

## ✨ What you get

| | |
|---|---|
| ⚠️ **Release alerts** | Breaking changes, migrations, new packages, new environment variables and API changes |
| 📊 **Impact score** | LOW to CRITICAL, based on the size of the change and the files it touches |
| 🗂️ **Files by area** | Grouped into API, UI, Database, Config, Tests and more |
| 🏷️ **Automatic tags** | `feat:`, `fix:` and `docs:` become Feature, Bug Fix and Docs |
| 🔗 **Context** | Approvers, linked issues, branches and a short diff |
| 📦 **Bulk import** | Bring in old pull requests from the web app |
| 🛟 **Your notes stay** | Syncing again leaves anything you wrote below the footer line alone |

<details>
<summary><b>See an example page</b></summary>

<br>

> ### [#48] feat(auth): add passwordless login
>
> 📊 **HIGH impact (62/100)**<br>
> `@maya`: `feat/passwordless` → `main`<br>
> Approved by `@sam`<br>
> Linked issues: `#31`
>
> ⚠️ **Check before release**
> - Database migration: db/migrations/014_tokens.sql
> - New packages: nodemailer
> - New environment variables: LOGIN_LINK_SECRET
> - API files changed: src/api/auth/route.ts
>
> **Description**<br>
> Users can sign in with a link sent by email.
>
> **Files changed**<br>
> **API** · modified src/api/auth/route.ts (+88 / -9)<br>
> **UI** · modified src/components/Login.tsx (+96 / -3)<br>
> **Database** · added db/migrations/014_tokens.sql (+28 / -0)<br>
> **Config** · modified package.json (+2 / -0)

</details>

## 🚀 Automatic sync

Add this to the repository you want to document. There is no server to run.

**1. Prepare Notion.** Create an empty full-page database, then create a token in the [Notion developer portal](https://www.notion.so/developers). If you use an internal connection instead of a personal access token, give it access to the database.

**2. Add two secrets** under **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `NOTION_TOKEN` | Your Notion token |
| `NOTION_DATABASE_ID` | The database URL or its ID |

**3. Add the workflow.** Copy [`templates/merge-notes.yml`](templates/merge-notes.yml) to `.github/workflows/merge-notes.yml`. The main part is:

```yaml
- uses: neeelbhavsar/merge-notes@main
  with:
    notion-token: ${{ secrets.NOTION_TOKEN }}
    notion-database-id: ${{ secrets.NOTION_DATABASE_ID }}
    pr-number: ${{ github.event.pull_request.number || inputs.pr-number }}
```

**4. Merge a pull request.** Its page appears in Notion, and any missing columns are added for you.

> [!TIP]
> Copy [`templates/pull_request_template.md`](templates/pull_request_template.md) to `.github/` as well. Each heading your team fills in becomes a section in Notion.

## 💻 Web app

Use it to import old pull requests and see which ones are already in Notion. You need [Node.js 24](https://nodejs.org).

```bash
git clone https://github.com/neeelbhavsar/merge-notes.git
cd merge-notes
npm install
npm run dev
```

1. Open http://localhost:3000 and click **Get Started**.
2. Connect GitHub with a [classic token](https://github.com/settings/tokens) that has the `repo` scope, then connect Notion.
3. Open a repository, click **Select not synced**, then **Sync selected**.

> [!WARNING]
> Run the web app on your own computer. It keeps your tokens unencrypted in the browser and has no login of its own, so it isn't ready to be hosted publicly.

## ❓ FAQ

<details>
<summary><b>Is it really free?</b></summary>

<br>

Merge Notes is free. GitHub Actions is free for public repositories and has a monthly free allowance for private ones.

Notion's Free plan has a lifetime block limit in many workspaces: 1,000 blocks with two or more members, or 5,000 for one-person workspaces created since November 23, 2026. Deleting content doesn't give blocks back. Pages are kept small, often around 10 blocks, and unchanged pull requests aren't rewritten. Notion says personal access tokens are exempt. See [Notion's block limits](https://developers.notion.com/reference/workspace-block-limits).

</details>

<details>
<summary><b>How do I sync a pull request that is already merged?</b></summary>

<br>

Open **Actions → Merge Notes → Run workflow** and enter its number. For many at once, use the web app.

</details>

<details>
<summary><b>What about pull requests from forks?</b></summary>

<br>

GitHub doesn't share secrets with them, so automatic sync skips them. Sync them by number as described above.

</details>

<details>
<summary><b>Can I edit the Notion pages?</b></summary>

<br>

Yes. Add your notes below the footer line. Changes to the generated part are replaced if the pull request changes and is synced again. Don't edit the `Sync State` column.

</details>

<details>
<summary><b>The sync says it could not find my database</b></summary>

<br>

Your Notion token can't open it. If you use an internal connection, give it access to the database, and check that you copied the database's link and not that of the page around it.

</details>

## 🛠️ Development

```bash
npm test
npx tsc --noEmit
npm run build
```

| Path | What it does |
|---|---|
| `action.yml`, `scripts/` | The GitHub Action |
| `src/lib/pr-docs.ts` | Rules that turn a pull request into page content |
| `src/lib/notion-sync.ts` | Creates and updates Notion pages |
| `src/app/` | The web app |

The Action runs without `npm install`, so the files it uses in `src/lib` must not import packages.

Issues and pull requests are welcome.

## 📄 License

[MIT](LICENSE) © Neel Bhavsar
