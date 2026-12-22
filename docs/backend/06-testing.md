# 6. Test the Change

Backend tests sit beside the code they test and run against the Docker test
database. The [testing workflow](../local-development/workflows/testing.md) owns test
ownership, runner choice, and required checks; this guide covers what is specific
to the backend.

## Place Tests Beside Their Owners

- Put `<owner>.test.ts` beside its service, policy, schema, or validator. Call the
  owner directly and use the real database for persistence behavior.
- Test route guards directly in `policies/<feature>.policies.test.ts`, then prove
  each guard is attached with an HTTP case in the route suite.
- Test hooks, request validation, and HTTP wiring alongside the route plugin in
  `<feature>.routes.test.ts`, using `app.inject()` on `buildApp()` from `src/app.ts`.
  Keep HTTP suites spanning several capabilities with the shared feature code. Tests for
  `db/` scripts and `integrations/` sit beside those files.
- Keep each behavior matrix with its owner. Cross-domain and cross-layer suites
  assert only the integration behavior they add, not another domain's CRUD, policy,
  and validation matrix.
- Give each non-trivial domain a focused runner and package command that discovers
  its owner tests and route tests together; related-test selection follows Vitest's
  import graph without a separate owner registry.
- Start a new suite from the [test scaffold](README.md#scaffold-a-feature-owner).

## Use the Test Environment

- Tests run in Vitest's `node` environment, one file at a time, because suites share
  the test database. [vitest.config.mts](../../backend/vitest.config.mts) owns these
  settings.
- [src/common/test/env.ts](../../backend/src/common/test/env.ts) loads `.env.test` and
  rejects non-test database URLs before any other module loads. Keep environment
  loading out of files that import the database client: ES module imports run before
  the file's own code.
- [src/common/test/setup.ts](../../backend/src/common/test/setup.ts) confirms the
  connection targets a `_test` database, then seeds shared defaults.
  [defaultFixtures.ts](../../backend/src/common/test/fixtures/defaultFixtures.ts)
  seeds the shared program and homepage examples for each suite and removes them
  after domain cleanup. Tests must not depend on existing business records or
  retired migrations; required application seeds stay in the data init.
- Use the shared test app and database helpers so route composition,
  authentication, errors, and cleanup follow repository conventions. Keep reusable
  fixtures in `backend/src/common/test/` and route-test helpers beside their route
  suites. Service fixtures must not import the HTTP app.
- Keep fixtures deterministic. Each case owns or resets its mutable data and cleans
  up created records without weakening foreign-key or history assertions.
- `vi.mock` calls move to the top of the file. Create values a mock factory uses with
  `vi.hoisted`, and give mocked default imports a `default` key.

## Cover Public and Persistence Behavior

- Cover authentication, route permission, validation, success, not-found
  concealment, conflict, destructive behavior, and stable error responses as
  applicable.
- Exercise route permissions with tokens that explicitly lack the required
  capability; role-default tokens do not prove the hook contract.
- Test transaction rollback once in the shared data service suite. Feature tests
  cover their rejection criteria, concurrency rules, and external-side-effect
  compensation or retry behavior.
- Test status transitions, assignment changes, and relationship changes separately
  from broad full-update happy paths.
- Verify database constraints and linked historical records after delete, archive,
  or deactivation.
- Add malformed path-parameter tests, boundary dates, duplicate identifiers,
  concurrent or stale mutations, and failure injection when the changed contract
  makes them relevant.
- For a focused mutation, first change an unrelated field through its authoritative
  workflow, then issue the focused command and assert that the unrelated data
  survives. Keep that assertion with the focused command's existing coverage.

## Cover the Access Matrix

For scoped resources, test an administrator, the resource's own user, a user with
shared read access, and an unrelated user. When resource visibility is broader than
record metadata, include a record with no matching program or domain association to
prove the boundary is the resource row. Verify reads, direct filtered reads, create,
update, move or reassign, delete, returned capability fields, and absent consumer
controls as applicable.

## Leave Audits to the Data Service

Feature suites assert a mutation's response and stored data, not its `audit_log`
rows or audit columns. The audit triggers behave the same on every data table, so
the [data service suite](../../backend/src/common/services/dataService.test.ts)
tests them once.

Seed and clean up with the `sql` client from the
[test database helpers](../../backend/src/common/test/db.ts). Its session sets
`app.audit_writes`, so direct fixture writes pass the audit triggers. Services keep
the app client, which rejects writes made outside `transaction()`. The shared setup
removes each suite's audit rows when the suite finishes.

## Run the Focused Runner

Use the [testing workflow](../local-development/workflows/testing.md) to choose the focused
Docker-backed runner, required checks, and broader verification. Verify focused
normal and shuffled runs (`--sequence.shuffle`) and `npm run test:related`
selection. Exclude tests from production builds and source coverage.
