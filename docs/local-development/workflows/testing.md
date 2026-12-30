# Testing

Tests sit beside the code they test. CI runs the affected ones on every pull
request; run them yourself to try a change or reproduce a failed check.

This guide walks you through placing a test, finding what your change affects,
and running the matching checks. Backend test cases are covered in
[6. Test the Change](../../backend/06-testing.md).

## Step 1: Place the Test

Put each test beside the file it tests, named after it (`Table.tsx` →
`Table.test.tsx`). Test each behavior where it's built:

| Behavior | Tested in |
|---|---|
| A shared component's own behavior | That component's test |
| A page's data, actions, and permissions | That page's or feature's test |
| API contracts, permissions, and saved data | The backend tests |
| Layout, scrolling, and browser focus | A Playwright browser test |
| Everything else in the UI or logic | A Vitest test |

Add a test when it covers something existing tests miss. For tests that need
real query state, use the isolated query client from
`frontend/src/tests/queryClientTestUtils.tsx`.

## Step 2: See What Your Change Affects

From the project root:

```bash
npm run report:changes
```

It lists your committed and uncommitted changes against `origin/develop` and the
checks they select, the same way CI does. Add `-- --base <ref>` to compare with
another branch.

## Step 3: Run the Checks

Run the ones your change selected:

| Check | Command |
|---|---|
| Frontend tests | `npm --prefix frontend test -- --changed origin/develop` |
| Backend tests | `docker compose exec -T -e NODE_ENV=test backend npm run test:related -- <paths>` |
| Browser tests | `npm --prefix frontend run test:browser -- <spec>` |
| Lint and types | `npm run lint && npm run typecheck` |
| Shell scripts | `bash -n <script>` and `shellcheck <script>` |
| Migration history | `node scripts/ci/check-migrations.ts` |
| Deploy planning | `bash scripts/ci/test-deploy.sh` |

Pass backend paths relative to `backend/`, and frontend test paths after `--` to
run specific files.

**First-time setup:**

- Backend tests need the `backend` and `db_test` containers running and the test
  database migrated:
  `docker compose exec -T backend npm run db:migrate:test`.
- Browser tests need Chromium once: `npm --prefix frontend run test:browser:install`.

## Test Ownership

Each test covers what its own file is responsible for. A shared component's test
proves the shared behavior once, and page tests don't repeat it. A test that
spans several features only checks how they connect.

Test loaded data through the screen that shows it: mock the API function and let
the real hook run, so the test covers the request, loading, failure, and retry
together. A hook that only loads data doesn't need its own test. Give a hook its
own test when it adds logic, such as saving, paging, or preferences.
