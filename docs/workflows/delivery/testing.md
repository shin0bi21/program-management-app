# Testing

Run test commands from the project root. Both applications run on Vitest;
import test APIs such as `describe`, `it`, `expect`, hooks, and `vi` from
`vitest` in every test file instead of relying on globals.

## Choose a Runner

| Need | Command |
|---|---|
| Shell syntax (`bash -n`), ShellCheck, lint, and script typechecking | `node scripts/ci/check-static.ts` |
| Deployment safety tests | `bash scripts/ci/test-deploy.sh` |
| Backend tests (inside Docker against `db_test`) | `docker compose exec -T -e NODE_ENV=test backend npm test` |
| Frontend tests | `npm --prefix frontend test` |
| Real-browser components | `npm --prefix frontend run test:browser` |
| Preview changed-suite selection | `node scripts/reports/file-changes-report.ts --json` |
| Migration history | `node scripts/ci/check-migrations.ts` |

### Focused Runs

Pass any path or Vitest arguments directly to the backend container or frontend npm script:

```bash
docker compose exec -T -e NODE_ENV=test backend npm test -- tests/auth/
npm --prefix frontend test -- src/pages/Staff/Tasks
```

Ensure the Docker test stack is running and `db_test` is migrated before running
backend tests (`docker compose up -d backend db_test` and
`docker compose exec -T backend npm run db:migrate:test`). For targeted
dependency-graph runs matching CI, use `npm run test:related -- <paths...>`
inside the backend container or `npm --prefix frontend test -- --changed origin/develop`.
You can also invoke domain npm scripts directly inside the container (such as
`npm run test:auth` or `npm run test:hours`).

### Verification Expectations

CI runs changed-path routing via `scripts/ci/select-tests.ts` (see
[Changed-Path Routing](ci.md#changed-path-routing)); Playwright runs separately
(see [Workflow Topology](ci.md#workflow-topology)). Keep test imports visible to
Vitest's dependency graph.

Before review or handoff, run focused tests and the affected static/deploy or
application suites appropriate to the risk, plus the migration history check
when `backend/db` changes. Use `node scripts/ci/check-static.ts` for shell,
lint, and script-typecheck changes. Reuse results while the tested files and
relevant environment remain unchanged. Report the checks run and any unverified
boundaries.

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
npm --prefix frontend run test:browser
```

Playwright starts an isolated gallery on port 4174. Stories live beside their
components as `*.story.tsx` and specs live in `frontend/playwright/tests/`.
See [Workflow Topology](ci.md#workflow-topology) for the CI schedule and trace
retention.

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
- `Modal`, `Checklist`, `NoteModal`, `FloatingSelect`, and
  `getFormSubmitStatus` each test locking, feedback, dismissal, and list states
  once. A form modal suite tests only its own payload mapping, domain rules,
  and remote options.
- Keep standard DOB and date validity, formatting, input bounds, date
  arithmetic, cycle-range calculations, and calendar interactions with the
  shared owners. Page and form suites cover domain context, eligibility,
  commands, and saved-payload coordination.

### Data, Queries, and Policy

- API adapters own methods, paths, serialized inputs, cancellation, response
  shaping, and normalization. Mock the centralized client.
- Domain query hooks test the decisions they add: enabled conditions, derived
  keys or adapter inputs, and domain shaping. Mock the shared query owner and
  invoke its request callback when that exercises the contract. Use an isolated
  QueryClient when the test needs a real query lifecycle. A hook that only
  spreads its inputs into the key and forwards them unchanged to its adapter
  needs no test.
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

- Follow [Test the Change](../../backend/06-testing.md) for backend suite
  placement and shared fixtures.
- Cover SQL semantics with backend query or service tests and representative
  API checks. Test database preservation and recovery with workers against
  disposable databases.
- Deployment safety tests live in `scripts/ci/test-deploy.sh`, and CI selects
  them when deployment inputs change.
- Validate other repository scripts with lint, typechecking, shell checks where
  applicable, and representative command output. For `scripts/dev/` wrappers,
  check the wrapper with shell checks and manual verification, and cover
  database behavior in worker tests. Use the change report
  (`node scripts/reports/file-changes-report.ts --json`) to inspect suite
  selection. Register new TypeScript script folders in root lint.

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
