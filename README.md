# Merge Notes

Documents GitHub pull requests in a Notion database. It uses fixed rules, not AI.

Each PR gets one Notion page with its description, files grouped by area, a short diff, an impact score, approvers, linked issues, and alerts for breaking changes, migrations, new packages, new environment variables and API changes.

## Automatic sync with GitHub Actions

1. In Notion, create an integration and a database, then share the database with the integration (`...` > Connections). Missing columns are added for you.
2. In the repository you want to document:
   - Add the secrets `NOTION_TOKEN` and `NOTION_DATABASE_ID` (an ID or the database URL).
   - Copy `templates/merge-notes.yml` to `.github/workflows/`.
   - Optional: copy `templates/pull_request_template.md` to `.github/`.
3. Merge a PR. To sync an older one, or one from a fork (GitHub does not share secrets with those), open Actions > Merge Notes > Run workflow and enter its number.

## Web app

Requires Node 24.

```bash
npm install
npm run dev
```

Open http://localhost:3000, connect GitHub (classic token with `repo` scope) and Notion, then open a repository to see which PRs are already in Notion.

To import old PRs, click **Select not synced** (or tick PRs one by one) and then **Sync selected**. The first 100 PRs are listed; use **Load more** for older ones.

## Good to know

- **Your notes are safe below the footer line.** Syncing again replaces only the blocks this tool wrote. Do not edit the `Sync State` column.
- **Notion's Free plan has a lifetime block limit** in many workspaces: 1,000 with two or more members, 5,000 for one-person workspaces created since November 23, 2026. Deleting content does not free it up. Pages are kept small (often around 10 blocks) and unchanged PRs are not rewritten. See [Notion's block limits](https://developers.notion.com/reference/workspace-block-limits).

## Checks

```bash
npm test
npx tsc --noEmit
npm run build
```

## License

[MIT](LICENSE)
