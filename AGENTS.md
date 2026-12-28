# Codex Instructions

## Repository boundary

- Treat this repository as the workspace boundary.
- Do not read files outside this repository unless the user explicitly asks for that path or approves the access.
- Prefer repo-local instructions, skills, and configuration over global user-level Codex files.
- Do not inspect dependency directories such as `node_modules`.
- Respect `.gitignore`, `.openaiignore`, and `.codexignore` when searching or reading files.

## Canonical documentation

- Use this file as the single automatic agent entry point.
- Follow [Documentation Maintenance](docs/README.md#write-and-maintain-a-guide) when writing or editing guides.
- During implementation and review, follow the affected backend owner guides and applicable scaffolds; use [Script Structure](docs/coding-standards/scripts.md) for scripts.
- Review every changed file in full against current standards, including unchanged functions and helpers. Bring the whole file into alignment when fixes are authorized, preserving behavior; do not limit the pass to diff hunks.
- Follow [Code Readability](docs/coding-standards/readability.md) for names, expressions, control flow, and spacing, and [Code Documentation](docs/coding-standards/documentation.md) for function design recipes and comments.
- Follow [TypeScript Contracts](docs/coding-standards/typescript-contracts.md) for boundary types and inference. Follow [Data Shapes and Boundaries](docs/coding-standards/typescript-contracts.md#data-shapes-and-boundaries) for consistent contracts across layers and for raising concerns before adding conversion or compatibility layers.
- Follow [Dates and Times](docs/coding-standards/date-and-time.md) for business dates, clock times, event timestamps, date arithmetic, and timezone boundaries.
- For implementation and shipping, use [01-implement-changes](.agents/skills/01-implement-changes/SKILL.md) → [02-isolate-changes](.agents/skills/02-isolate-changes/SKILL.md) → [03-review-changes](.agents/skills/03-review-changes/SKILL.md) → [04-ship-changes](.agents/skills/04-ship-changes/SKILL.md) → [05-complete-changes](.agents/skills/05-complete-changes/SKILL.md). Finish one concern before starting the next.
- Individual phase requests invoke only that skill. Follow each skill's procedure.
- Never commit, push, open/merge a PR, or deploy without explicit approval; stop at the requested phase.
- Start application work at the routing overview in `README.md`.
- Before developing or changing a frontend feature, follow [scripts/architecture/frontend.ts](scripts/architecture/frontend.ts), `npm run scaffold:frontend -- --help`, ESLint rules, coding standards, and the affected components' source contracts and colocated tests.
- Read `docs/backend/README.md` before changing backend behavior, then follow its numbered development flow: database, access (authentication, roles, permissions, and policies), services, routes, errors, and testing, plus the reference-data and integrations guides.
- Choose the workflow category from `README.md`; use `docs/local-development/setup/04-containers.md` for Docker, dependency, and restart procedures; use `docs/backend/01-database.md` for migrations and `docs/local-development/setup/06-troubleshooting.md` for local diagnostics.
- Read `docs/local-development/workflows/ci.md` for GitHub Actions, test-runner composition, required checks, sharding, caching, CI architecture, and workflow-speed investigations.

## Stable invariants

- Never check out, reset, commit to, push to, or otherwise modify `main` directly; always verify the active branch before destructive Git commands or branch deletion flags such as `gh pr close --delete-branch`.
- Do not change pinned runtime, database, framework, or TypeScript versions unless the user explicitly requests it.
- Never edit a committed migration or one applied to a shared environment. Retire applied files only through the explicitly authorized, verified [reset migrations workflow](docs/local-development/workflows/reset-migrations.md). An uncommitted migration used only in confirmed-disposable local databases may be folded before shipping, but reset every affected database so checksums and generated types match.
- Preserve the hook ordering, permission checks, and route guards defined in `docs/backend/04-routes.md`.
- Use parameterized database queries and join existing transactions rather than opening nested transactions.
- Use `requireEnv()` for required backend environment variables.
- Escape user-controlled values interpolated into email HTML.

## Testing

- Use `docs/local-development/workflows/testing.md` as the canonical repository testing guide. Follow its suite ownership, focused/full runner selection, evidence-reuse, CI-gate, browser-test, and shell-check rules together with the affected backend owner guide or colocated frontend tests.
