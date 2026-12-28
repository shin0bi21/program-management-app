# 5. Handle Failures

When something goes wrong, the backend throws an error and one global handler
turns it into the response. You never build an error response yourself.

This guide walks you through choosing the error to throw, naming database
conflicts, and tracing a failure a user reports.

:::note[Common patterns]
This guide covers the common patterns: typed errors and constraint messages.
Your feature may need something outside them. When it does, start from the
closest pattern here and keep its rules, and check with the team before adding a
new one.
:::

## Step 1: Throw the Right Error

Import errors from `common/errors.ts` and throw them from the service, hook, or
guard where the problem is found:

```ts
throw new NotFoundError('Task not found');
```

| Error | Status | Throw it when |
|---|---|---|
| `BadRequestError` | 400 | The input is invalid |
| `UnauthorizedError` | 401 | The caller isn't signed in |
| `ForbiddenError` | 403 | The caller isn't allowed |
| `NotFoundError` | 404 | The record doesn't exist |
| `ConflictError` | 409 | The change conflicts with saved data |
| `PayloadTooLargeError` | 413 | The body or file is too big |
| `LockedError` | 423 | The account or record is locked |
| `TooManyRequestsError` | 429 | The caller hit a rate limit |
| `ServiceUnavailableError` | 503 | The database or an outside service is down |
| `InternalServerError` | 500 | Something unexpected happened |

A few rules for choosing (following [Google AIP-193](https://google.aip.dev/193)):

- An empty list is a success: return 200 with no items, not 404.
- Users see 4xx messages, so write them in plain language.
- To keep the original error for the logs, attach it:
  `Object.assign(new ConflictError('...'), { cause })`.

## Step 2: Name Database Conflicts

When a save breaks a database rule, such as a duplicate name or a record that's
still in use, the database reports the constraint's name. Give each constraint
your service can hit a message, in a map at the top of the service:

```ts
const TASK_CONSTRAINTS: ConstraintErrors = {
  fk_tasks_program_category: 'This category is not enabled for the selected program.',
};
```

Pass the map to `transaction()`, and those failures become 409s with your
message. Word them like this:

| Problem | Message |
|---|---|
| Still in use | `{Record} cannot be {deleted\|removed} because {reason}` |
| Duplicate | `A {record} with this {field} already exists` |

Anything not in the map is handled automatically:

| Failure | Becomes |
|---|---|
| Duplicate value (`23505`) | 409 |
| Two saves colliding | 409, asking the user to try again |
| Database connection lost | 503 |
| Malformed or oversized JSON | 400 or 413 |
| Anything else | 500 |

## Step 3: Trace a Reported Failure

Every error response has this shape:

```json
{
  "error": "Validation failed",
  "details": [{ "field": "email", "message": "Invalid email address" }],
  "requestId": "def-456"
}
```

1. Ask the user for the `requestId`, or find it in the browser's network tab.
2. Search the backend logs for it. Each failure is logged once as one JSON line,
   with the status, the details, and where it was thrown.

In production, 5xx responses show a generic message to the user; the real one is
in the log.

Code that runs outside a request, such as startup or background cleanup, logs its
own failures with `errorForLog(error)` and a prefix naming the subsystem.

:::danger[Keep secrets out of logs]
Logs are kept and searchable. Never log tokens, cookies, passwords,
authorization headers, or other secrets.
:::
