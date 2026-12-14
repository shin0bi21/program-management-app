# Backend Testing

## Own Tests by Domain

- Apply the shared [test ownership contract](../workflows/delivery/testing.md#test-ownership) to domain filters, permissions, and canonical row projections.
- Give each non-trivial backend domain a focused runner and package command. Discover its colocated owner tests and route integration tests together; related-test selection follows Vitest's import graph without a separate owner registry.
- Keep domain behavior owned by that suite. Cross-domain suites should retain only integration assertions at their boundary, not duplicate another domain's CRUD, policy, and validation matrix.
- Use the shared test application and database helpers so route composition, authentication, errors, and cleanup follow repository conventions.
- Keep fixtures deterministic and clean up created records without weakening foreign-key or history assertions.
- Shared program and homepage examples are seeded explicitly by `src/common/test/fixtures/defaultFixtures.ts` for each suite and its created rows are removed after domain cleanup; tests must not depend on existing business records or retired migrations inserting examples. Required application seeds remain in the database data init.

## Backend Test Environment

- Backend tests run in Vitest's `node` environment, one file at a time, because suites share the Docker test database. [vitest.config.mts](../../backend/vitest.config.mts) owns these settings.
- [src/common/test/env.ts](../../backend/src/common/test/env.ts) loads `.env.test` and rejects non-test database URLs before any other module loads. Keep environment loading out of files that import the database client: ES module imports run before the file's own code.
- [src/common/test/setup.ts](../../backend/src/common/test/setup.ts) confirms the open connection targets a `_test` database, then seeds shared defaults.
- `vi.mock` calls move to the top of the file. Create values a mock factory uses with `vi.hoisted`, and give mocked default imports a `default` key.

## Colocate Tests with Their Owners

- Put `<owner>.test.ts` beside its service, policy, schema, or validator. Call the owner directly; use the real database for persistence behavior.
- Test route guards directly in `policies/<feature>.policies.test.ts`, then prove each guard is attached with an HTTP case in the route suite.
- Keep hooks, request validation, and HTTP wiring in `routes/<feature>.routes.test.ts`, using `app.inject()` on `buildApp()` from `src/app.ts`. Tests for `db/` scripts and `integrations/` sit beside those files.
- Keep reusable fixtures in `backend/src/common/test/` and route-test helpers in the feature's `routes/` folder; service fixtures must not import the HTTP app. Each case owns or resets its mutable data.
- Exclude tests from production builds and source coverage. Verify focused normal/shuffled runs (`--sequence.shuffle`) and `npm run test:related` selection.

## Scaffold a Backend Test

Run `npm run --silent scaffold:backend -- test service` from the repository root. Choose `service` for commands and persistence, `query` for filtering and read scope, `policy` for access decisions, or `route` for HTTP wiring. Each preset prints example Vitest cases. Substitute the feature’s actual imports, fixtures, and cleanup, and keep the cases its owner needs.

## Cover Public and Persistence Behavior

- Cover authentication, route permission, validation, success, not-found concealment, conflict, destructive behavior, and stable error responses as applicable.
- Exercise route permissions with tokens that explicitly lack the required capability; role-default tokens do not prove the hook contract.
- For scoped resources, test administrator, own, shared-readable, and unrelated users. Include a record whose metadata does not match the relationship granting resource visibility.
- Keep each behavior matrix at its owning layer; cross-layer tests cover only their added integration behavior.
- Test transaction rollback once in the shared data service suite. Feature tests cover their rejection criteria, concurrency rules, and external-side-effect compensation or retry behavior.
- Test status transitions, assignment changes, and relationship changes independently from broad full-update happy paths.
- Verify database constraints and linked historical records after delete, archive, or deactivation behavior.
- Add malformed path-parameter tests, boundary dates, duplicate identifiers, concurrent or stale mutations, and failure injection when the changed contract makes them relevant.
- When testing focused mutations, first change an unrelated field through its authoritative workflow, then issue the focused command and assert that unrelated data survives. Keep the preservation assertion with the focused command's existing coverage.

## Leave Audits to the Data Service

Feature suites assert a mutation's response and stored data, not its `audit_log` rows or audit columns. The audit triggers behave the same on every data table, so the [data service suite](../../backend/src/common/services/dataService.test.ts) tests them once.

Seed and clean up with the `sql` client from the [test database helpers](../../backend/src/common/test/db.ts). Its session carries the `test.fixture` operation, so direct fixture writes pass the audit triggers. Services keep the app client, which rejects writes made outside `transaction()`. The shared test setup removes each suite's audit rows when the suite finishes.

## Run the Owned Runners

Use the [testing workflow](../workflows/delivery/testing.md) to choose focused Docker-backed runners, required checks, and broader verification. Migration changes also follow the [database guide](database.md#create-a-migration).
