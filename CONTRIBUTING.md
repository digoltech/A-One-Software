# Contributing

## Setup

1. Install Bun **1.3.6**, Node.js **24**, and Git. Use Git Bash on Windows for Git hooks.
2. Clone the repository and run `bun install` at the root. Commit `bun.lock` whenever
   dependencies change; use `bun install --frozen-lockfile` to reproduce an install.
3. Follow the README's local environment setup. Use your own development database;
   never share production credentials or commit environment files.
4. Generate the Prisma client with `bun run prisma:generate`, then start with
   `bun run dev`. Hooks are installed by `prepare` during dependency installation.

Read [coding_standard.md](coding_standard.md), [ui_standar.md](ui_standar.md), and
[pre-commit.md](pre-commit.md) before your first change.

## Working together

- Branch from the current default branch. Use descriptive branches such as
  `feat/booking-filters`, `fix/agency-scope`, or `docs/contributor-guide`.
- Keep each PR focused. Coordinate edits to shared contracts, common UI, database
  migrations, and dependency versions early; avoid unrelated formatting churn.
- Write Conventional Commit messages, for example `fix(api): reject cross-agency edits`.
- Update relevant documentation and tests alongside behavior changes. Explain new
  environment variables and dependencies; use only placeholder values in examples.
- Request at least one approving review and resolve feedback before merging. Prefer
  squash merges with a Conventional Commit title; keep individual PR commits valid too.
- Describe deployment order and rollback limits for migrations or breaking contracts.
  Do not rewrite another contributor's published branch without coordination.

## Verification

```bash
bun run check:staged       # Formats and lints staged files
bun run check:changed origin/main HEAD  # Read-only; use the actual target branch
bun run lint              # Web and API
bun run lint:shared
bun run lint:tooling
bun run format:check
bun run typecheck
bun run test              # Existing API test script and its isolation boundaries
bun run test:security-web
bun run i18n:check
bun run test:tooling       # Isolated Git-hook and changed-file scenarios
bun run build             # Before release or when build behavior is affected
```

`bun run check:all` runs the non-build checks above sequentially and stops on the
first failure. Some existing checks may fail on baseline debt; distinguish existing
failures from regressions in your PR. Never use a real production database for tests.
Live database security checks remain separate and require their documented setup.

## CI and repository settings

The **Contributor quality** workflow checks PRs and pushes to `main`/`master`.
**Changed files and commit messages** is the blocking job: it checks complete changed
files without modifying them, validates new PR commits, and tests contributor tooling.
Existing history is not retroactively checked. Push runs do not lint old commit history.

**Repository baseline (advisory)** independently reports repository-wide lint,
formatting, types, API tests, web security tests, and translations in the Actions
summary. It generates Prisma's client and uses synthetic test configuration with no
live database provisioned. It is initially advisory so existing debt can be fixed in
separate PRs; make it required once its baseline is consistently green.

A repository administrator should configure the default branch to require PRs,
one approving review, resolved review conversations, and the **Changed files and
commit messages** status check. If the default branch is renamed, update the workflow's
push filter. This change does not alter remote repository settings or release gates.
