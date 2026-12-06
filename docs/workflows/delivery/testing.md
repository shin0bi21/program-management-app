# Testing

Run the repository test commands from the project root. The runners prepare the
test environment and use the same suite entry points as CI.

Both applications run on Vitest. Import test APIs such as `describe`, `it`,
`expect`, hooks, and `vi` from `vitest` in every test file instead of relying on
globals.

## Choose a Runner

| Need | Command |
|---|---|
| Full application suite | `bash scripts/tests/test-app.sh` |
| Suites affected by branch and working-tree changes | `bash scripts/tests/test-app.sh --changed` |
| Preview changed-suite selection | `bash scripts/tests/test-app.sh --plan-changed` |
| Shell syntax (`bash -n`), ShellCheck, lint, and script typechecking | `bash scripts/tests/test-static.sh` |
| Backend APIs | `bash scripts/tests/backend/test-apis.sh` |
| Frontend tests | `bash scripts/tests/frontend/test-ui.sh` |
| Real-browser components | `bash scripts/tests/frontend/test-browser.sh` |
| Changed repository patterns | `node scripts/patterns/run-pattern-checks.ts --changed` |

### Focused Runners

Use the narrowest runner that covers the change. The `run-*-tests.sh` scripts
under `scripts/tests/backend/` and `scripts/tests/frontend/` cover domains and
shared platform code. For example, run `bash scripts/tests/backend/run-auth-tests.sh`
for backend authentication or `bash scripts/tests/frontend/run-task-tests.sh` for
the Tasks frontend.

Backend runners use the Docker test database and preserve development containers.
Use package commands such as `docker compose exec backend npm run test:auth`
for focused debugging and the repository runners for full-suite evidence.

### Changed and Full Runs

`--changed` includes committed, staged, unstaged, and untracked changes. The base
defaults to `origin/develop`, then the remote default branch. Set `TEST_APP_BASE_REF`
or pass a revision as in `bash scripts/tests/test-app.sh --changed HEAD~1`.

The [shared selector](../../../scripts/ci/select-tests.ts) uses Vitest's
dependency graph for both applications. Keep test imports visible to
that graph. Shared setup, configuration, dependencies, migrations, runner changes,
and unknown inputs select the relevant full suite. Deleted backend inputs also
require the full backend suite.

The full runner covers deployment checks, backend API tests, and frontend tests.
Playwright runs separately.

Before review or handoff, run focused tests, the changed pattern check, and the
changed or full suite appropriate to the risk. Use the static runner for shell
changes. Reuse results while the tested files and relevant environment remain
unchanged. Report the checks run and any unverified boundaries.

## Frontend Test Environments

| Behavior | Environment |
|---|---|
| Pure utilities, policy, and transport without browser globals | Vitest with `// @vitest-environment node` on the first line |
| Components, hooks, storage, DOM APIs, and browser globals | Vitest with default jsdom |
| Layout, scrolling, pointer behavior, and real browser focus | Playwright |

Verify performance claims at the largest supported viewport with targeted
render counts or browser evidence.

### Browser Component Tests

Install Chromium once and run the browser suite from the repository root.

```bash
npm --prefix frontend run test:browser:install
bash scripts/tests/frontend/test-browser.sh
```

Playwright starts an isolated gallery on port 4174. Stories live beside their
components as `*.story.tsx` and specs live in `frontend/playwright/tests/`. The
[browser workflow](../../../.github/workflows/playwright.yml) runs separately
from PR checks, on Mondays at 4:30 AM `America/Toronto` and on manual dispatch.
Failed runs retain traces for 14 days.

## Test Ownership

Choose the narrowest owner for each assertion.

| Suite | Owns |
|---|---|
| Hook or logic helper | Policy, transformations, async transitions, and lifecycle |
| Component | Rendered behavior, accessibility, interactions, and emitted values |
| Route component | Entry context, readiness, domain eligibility, and coordination |
| Integration/API | Behavior across boundaries, including permissions and persistence |

- Reuse existing coverage. Add a case when it covers distinct behavior or a
  meaningful failure risk.
- Test shared behavior once at its owner. Consumers cover added decisions,
  transformations, and coordination. Keep at most one representative
  composition check when the child's policy already has coverage. A parent
  suite can cover internal children.
- Assert observable outcomes where they occur, such as a record projection in
  an API response or a domain formatter in a table cell. Omit incidental UI,
  copied implementation, arbitrary sleeps, unchanged passthrough, and type
  shapes already checked by TypeScript.
- Exercise integration boundaries with real children or small typed stubs.
  Use explicit API fixtures. Cover errors, lifecycle, permissions, and
  eligibility with the owner that makes the decision.

### Frontend Routes and Components

- Keep route controls, selection, and actions real. Verify page-specific filters,
  permissions, readiness, request inputs, and cross-view coordination. A child
  test can verify that Delete emits a record, while the route test covers
  confirmation invoking the correct mutation.
- Type child stubs from the component's props. Capture domain inputs and invoke
  existing events. Leave filtering, queries, layout, validation, and eligibility
  to the child owner. Preserve representative checks that prove route
  coordination.
- Keep filter menu, search draft, and view menu interactions with
  `PageContainer` and its controls. In route tests, invoke the public controls
  and assert the resulting domain behavior. Retain real container rendering
  and readiness when observing its props.
- Keep page message aggregation, source cleanup, readiness and view
  transitions, isolation, dismissal, severity, and action state with
  `PageContainer`, `usePageMessageReporter`, and `PageMessageOverlay`. Consumer
  tests cover their message choices and domain recovery actions.
- Test remote modal options in the modal hook suite. Test rendered controls
  and status in the modal component suite. Give independently interactive
  subcomponents colocated coverage for their own behavior.
- Keep standard DOB and date validity, formatting, input bounds, date
  arithmetic, cycle-range calculations, and calendar interactions with the
  shared owners. Page and form suites cover domain context, eligibility,
  commands, and saved-payload coordination.

### Data, Queries, and Policy

- API adapters own methods, paths, serialized inputs, cancellation, response
  shaping, and normalization. Mock the centralized client.
- Domain query hooks own query keys, enabled conditions, adapter inputs,
  cursors, and domain shaping. Mock the shared query owner and invoke its
  request callback when that exercises the contract. Use an isolated
  QueryClient when the test needs a real query lifecycle.
- Shared query and UI owners cover sorting, pagination, accumulation,
  deduplication, ordering, stale responses, mapped errors, refresh, and retry
  where implemented. Feature tests cover their own filters, projections, and
  rendering.
- Shared reference and filter suites cover option shapes, display names, and
  ID-only output. Pages cover their field rules and request selections. Test
  preference field rules with the real shared hook, an isolated QueryClient,
  and a mocked API. Seed browser-local layout separately from account
  preferences.
- When a test uses a real QueryClient, create a fresh one with
  `frontend/src/tests/queryClientTestUtils.tsx`. Keep reusable fixtures in
  `frontend/src/tests/factories/` and scenario-specific values with the test.
- Pure policy tests cover representative, invalid, and boundary inputs. Cover
  every finite permission or capability case that changes access, available
  actions, or persisted values.
- When the workflow permits them, test out-of-order completion, repeated edits,
  rollback, reset during loading, and deletion followed by a late response.

### Backend and Scripts

- Follow [Backend Testing](../../backend/testing.md) for backend suite placement
  and shared fixtures. Mount new routes in both `backend/src/index.ts` and
  `backend/tests/shared/app.ts`.
- Cover SQL semantics with backend query or service tests and representative
  API checks. Test database preservation and recovery with workers against
  disposable databases.
- Deployment safety tests live in `scripts/tests/test-deploy.sh`. The full
  runner includes them, and CI selects them when deployment inputs change.
- Validate other repository scripts with lint, typechecking, shell checks where
  applicable, and representative command output. For `scripts/dev/` wrappers,
  check the wrapper with shell checks and manual verification, and cover
  database behavior in worker tests. Use the change report and
  `test-app.sh --plan-changed` to inspect suite selection. Register new
  TypeScript script folders in root lint.

## Organize Tests for Reading

- Colocate suites with their owners. Each test arranges its own state and runs
  independently.
- Separate setup, action, and assertions. Keep transitions together when they
  form one behavior. Place boundary cases beside the corresponding success case.
- Group substantial suites by behavior such as initialization, inputs,
  outcomes, failures, and cleanup. For routes, order cases by readiness,
  controls and views, selection and coordination, then commands and dialogs.
- Order every test file top-down to match application modules:
  1. `// @vitest-environment node` on line 1 when needed, followed by an optional `// Scope:` comment.
  2. Imports (external packages before local modules).
  3. Local type aliases, `vi.hoisted` state, and `vi.mock` module boundaries.
  4. Shared fixture constants used across cases.
  5. `describe` suite(s), with `beforeAll`/`beforeEach`/`afterEach`/`afterAll` hooks at the top of the suite before `it` cases (avoid mixing top-level `it` cases with `describe` blocks or placing hooks between cases).
  6. Local helper functions (`render*`, `build*`, `setup`, test harnesses) below the suite in caller order.
- Consolidate repeated setup without hiding scenario decisions.
- Use short section comments or `describe` blocks where they help. Keep small
  suites flat and include only groups the owner needs.
