# Testing

Run checks from the project root. Import Vitest APIs from `vitest` in each test.

## Choose a Runner

Start with the diff. The change report includes committed and working-tree changes against `origin/develop`, including untracked files.

```bash
npm run report:changes
```

Use `-- --json` for the complete report or `-- --base <ref>` to change the comparison base. Run the checks selected for the change. See [Changed-Path Routing](ci.md#changed-path-routing) for CI selection.

| Change | Focused check |
|---|---|
| Frontend source | `npm --prefix frontend test -- --changed origin/develop` or pass affected test paths after `--` |
| Backend source | `docker compose exec -T -e NODE_ENV=test backend npm run test:related -- <changed backend paths>` |
| Browser behavior | `npm --prefix frontend run test:browser -- <affected spec>` |
| Static checks | `npm run lint && npm run typecheck` (plus `bash -n` and `shellcheck` on `scripts/**/*.sh`) |
| Deployment checks | `bash scripts/ci/test-deploy.sh` |
| Migration history | `node scripts/ci/check-migrations.ts` when `backend/db` changes |

Pass backend paths relative to the backend directory. Start the backend and `db_test` services before running backend tests and migrate `db_test` with `docker compose exec -T backend npm run db:migrate:test`. Install Chromium once with `npm --prefix frontend run test:browser:install` when browser checks are needed.

Before review or handoff, run the affected suites and static, deployment, or migration checks. Reuse results while the tested diff and environment are unchanged. Report the checks run and any unverified boundaries.

## Test Ownership

- Test behavior where it is implemented. Add a case when it covers an outcome or regression that existing tests miss.
- Shared component tests cover shared behavior. Feature and page tests cover the data, actions, and permissions they own.
- API and integration tests cover contracts, permissions, and persistence. See [Backend Testing](../../backend/06-testing.md).
- Colocate tests with their owner. Use [isolated query clients](../../../frontend/src/tests/queryClientTestUtils.tsx) when exercising real query state.
- Use Vitest for logic and UI behavior. Use Playwright for layout, scrolling, and browser focus.
