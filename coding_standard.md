# Coding standard

These rules apply to all contributors. Automated checks enforce syntax, formatting,
and selected lint rules; reviewers enforce architecture and behavior.

## Toolchain and formatting

- Use Bun 1.3.6, Node.js 24, and the committed `bun.lock`. Install from the root.
- Use TypeScript with strict checking. Avoid `any`, unchecked assertions, and
  suppression comments; explain unavoidable exceptions beside the code.
- Prettier owns formatting: two spaces, double quotes, semicolons, trailing commas,
  and LF. Do not hand-format around it or commit unrelated formatting changes.
- Use descriptive camelCase for values/functions, PascalCase for components/types,
  and UPPER_SNAKE_CASE for true module constants. Follow nearby filename conventions.

## Architecture and contracts

- Keep Next.js route files and Express controllers thin. Put feature behavior in
  existing feature/service modules; extend existing helpers before adding duplicates.
- Put cross-application contracts in `packages/shared`; do not import application
  internals across workspaces. Keep shared modules independent of browser/server APIs.
- Validate untrusted inputs with Zod at boundaries. Reuse the API response envelope
  and error middleware; return actionable errors without exposing internal details.
- Centralize Prisma access through the existing client and service patterns. Use
  transactions for related booking, seat, payment, refund, and ledger writes.
- Avoid broad refactors in feature PRs. Document new dependencies and their purpose.

## Security and data

- Check authentication, role/permission, agency ownership, and branch scope on the
  server. A client-supplied identifier never proves access. Test denial cases.
- Use environment configuration. Never commit real credentials, environment files,
  private certificates, tokens, or passenger data; examples contain placeholders.
- Avoid logging personal data or authentication material. Preserve audit history and
  posted financial records; follow existing soft-delete and retention policies.
- Commit Prisma schema changes with a new migration. Do not edit migrations already
  applied by another contributor. Coordinate conflicting migrations before merging.
- Review migration data impact and deploy compatibility. Never run seed, reset, or
  destructive database commands against shared or production databases casually.

## Tests and reviews

- Add behavior tests for changed business rules, regressions, and access controls.
  Use synthetic fixtures and mocks or an explicitly disposable test database.
- Preserve existing test process isolation where fixtures replace modules; use the
  package scripts rather than combining all integration files into one test process.
- UI work follows [ui_standar.md](ui_standar.md). Workflow and review rules are in
  [CONTRIBUTING.md](CONTRIBUTING.md).
