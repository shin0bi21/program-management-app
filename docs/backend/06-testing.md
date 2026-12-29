# 6. Test the Change

Tests sit right beside the code they test and run against a separate test
database in Docker, so they never touch your local data.

This guide walks you through creating the test file, writing the cases, and
running them.

:::note[Common patterns]
This guide covers the common patterns: service, route, and access tests. Your
feature may need something outside them. When it does, start from the closest
pattern here and keep its rules, and check with the team before adding a new
one.
:::

## Step 1: Create the Test File

Name the test after the file it tests, in the same folder:

| Testing | Test file |
|---|---|
| A service, contract, or validator | `<name>.test.ts` beside it |
| A route guard | `<feature>.policies.test.ts` beside the policy |
| Routes (permissions, validation, responses) | `<feature>.routes.test.ts` beside the routes |
| A database script or integration | Beside the script |

## Step 2: Write the Cases

Write the cases for each file you created, then continue to
[Step 3](#step-3-run-the-tests):

- [Service Tests](#service-tests)
- [Route Tests](#route-tests)
- [Access Tests](#access-tests)

### Service Tests

Call the service function directly against the test database.

1. **Set up data** with the shared fixtures in `backend/src/common/test/`, and
   insert anything else with the `sql` client from `common/test/db.ts`.
2. **Cover what the change does:** success, not found, conflicts, deletes
   (including what happens to linked records), status changes, and boundary dates.
3. **For a single-part change**, such as a status update, edit an unrelated field
   first, then check it survived.
4. **Clean up** the records each case created.

Check the saved data and the returned record. The shared data service tests
already cover audit rows and rollback.

### Route Tests

Build the app with `buildApp()` and send requests with `app.inject()`.

1. **Permission:** call with a session that lacks the permission. Signed-out
   requests are covered for every route by the auth route tests.
2. **Validation:** send malformed IDs and invalid bodies.
3. **Guards:** prove each guard is attached with one request it should reject.
4. **Responses:** check the status code and body shape.

### Access Tests

For records that are limited by program or owner, run each operation as four
users: an administrator, the record's owner, a coworker who can only read it, and
an unrelated user. Check reads, filtered reads, create, update, reassign, delete,
and the `writable` flag on returned records.

## Step 3: Run the Tests

From the project root, with the containers running:

```bash
docker compose exec -T -e NODE_ENV=test backend npm run test:related -- <changed backend paths>
```

Pass paths relative to `backend/`. Test files run one at a time, because they
share the test database. Run once more with `--sequence.shuffle` to catch cases
that only pass in a certain order.

:::tip[Mocks]
When a mocked module needs a value, create it with `vi.hoisted`; mocks are moved
to the top of the file before other code runs.
:::
