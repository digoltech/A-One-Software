# Git hooks and commit messages

## Install

Use Bun 1.3.6, Node.js 24, and Git (including Git Bash on Windows). Run `bun install`
at the repository root. The `prepare` lifecycle installs Husky hooks automatically;
run `bun run prepare` to reinstall them. Hooks require Bun and Node on Git's PATH,
including when committing through an editor or desktop Git client.

Installation skips CI, `HUSKY=0`, `NODE_ENV=production`, and archives without `.git`.
Production-only dependency installs must set `NODE_ENV=production` or `HUSKY=0`.
Do not commit Husky's generated `.husky/_` files.

## Before each commit

`pre-commit` runs `bun run check:staged` using lint-staged:

1. Prettier formats supported staged files, excluding generated/private paths.
2. ESLint checks staged JavaScript/TypeScript using the appropriate web, API, or root
   configuration. Shared contracts and root tooling use the API's base rules.
3. Formatting is included in the commit. Lint errors and warnings block the commit.

No full tests, builds, or type checks run during commits. Fix lint failures manually
and stage the result. lint-staged retains its default backup and unstaged-change
handling: on partially staged files, unstaged changes are hidden during checks and
restored afterward. If restoration conflicts, follow lint-staged's recovery output;
do not discard the backup stash. Whole staged files are checked, including older
violations inside a file you change.

Run `bun run check:staged` manually, or use the read-only PR equivalent:

```bash
bun run check:changed origin/main HEAD
```

Use your actual target branch if it differs. This checks the merge-base diff and
does not rewrite files. Unsupported file types are skipped; deleted files are ignored.

## Commit messages

`commit-msg` runs commitlint against the message file. Use Conventional Commits:

```text
feat(web): add booking filters
fix(api): enforce agency ownership
docs: explain contributor setup
chore(tooling): update lint rules
feat(api)!: change the booking response contract
```

Allowed types come from the conventional preset: `build`, `chore`, `ci`, `docs`,
`feat`, `fix`, `perf`, `refactor`, `revert`, `style`, and `test`. Scopes are optional;
prefer `web`, `api`, `shared`, `db`, or `tooling` where useful. Headers are limited
to 100 characters. Follow the preset's subject rules; explain breaking changes in
the body using `BREAKING CHANGE:`. Standard merge/revert messages use commitlint's
default exemptions. Ticket IDs are optional.

Validate a message file with `bun run commitlint --edit <message-file>` or a range
with `bun run commitlint --from <base> --to HEAD`. PR CI checks all new commits,
so use `git commit --amend` or interactive rebase to fix messages before review.

## Troubleshooting and emergencies

- Missing hooks: run `bun run prepare`, then inspect `git config --get core.hooksPath`;
  it should point to `.husky/_`. Check for conflicting global hook configuration.
- Missing tools: reinstall with `bun install`; ensure your Git client can find Bun
  and Node 24. Avoid copying `node_modules` from another checkout.
- Windows: keep `.husky/*` as LF; `.gitattributes` enforces this. Run Git with Git Bash
  available. Do not add deprecated Husky bootstrap lines to hook files.
- An urgent one-off bypass is `HUSKY=0 git commit ...` in Git Bash, or temporarily set
  `$env:HUSKY = "0"` in PowerShell and remove it afterward with
  `Remove-Item Env:HUSKY`. Record why in the PR and run checks manually. CI still
  enforces changed-file quality and PR commit messages. Do not disable hooks globally.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full verification and review workflow.
