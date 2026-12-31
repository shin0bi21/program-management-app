# 6. Handle Failures

When something goes wrong, the backend throws an error and one global handler
turns it into the response. You never build an error response yourself.

## Scaffold

The `mutation` outlines already include the "not found" and "not allowed" errors and
an example map of conflict messages. Fill in your own wording.

## Implement

### Step 1: Throw the Right Error

Import errors from `common/errors.ts` and throw them from the service, hook, or
guard where the problem is found:

```ts
throw new NotFoundError('Task not found');
```

| Error | Status | Throw it when |
|---|---|---|
| `BadRequestError` | 400 | The input is invalid |
| `UnauthorizedError` | 401 | The caller isn't signed in |
| `ForbiddenError` | 403 | The caller isn't allowed to do this |
| `NotFoundError` | 404 | The record doesn't exist, or the caller can't see it |
| `ConflictError` | 409 | The change conflicts with saved data |
| `PayloadTooLargeError` | 413 | The body or file is too big |
| `LockedError` | 423 | The account or record is locked |
| `TooManyRequestsError` | 429 | The caller hit a rate limit |
| `InternalServerError` | 500 | Something unexpected happened |

Users see the message on any 4xx error, so write it in plain language. To keep the
original error for the logs, attach it:
`Object.assign(new ConflictError('...'), { cause })`.

An empty list isn't an error. Return 200 with no items.

### Step 2: Name Database Conflicts

When a save breaks a database rule, such as a duplicate name or a record that's
still in use, the database reports the constraint's name. Give each constraint
your service can hit a message, in a map at the top of the service:

```ts
const TASK_CONSTRAINTS: ConstraintErrors = {
  fk_tasks_program_category: 'This category is not enabled for the selected program.',
};
```

Pass the map to `transaction()`, and those failures become 409s with your
message. For a record that's still in use, say why: "This program cannot be deleted
because it has sessions." For a duplicate, name the field: "A school with this name
already exists."

Anything not in the map is handled automatically:

| Failure | Becomes |
|---|---|
| Duplicate value (`23505`) | 409 |
| Two saves colliding | 409, asking the user to try again |
| Database connection lost | 503 |
| Malformed or oversized JSON | 400 or 413 |
| Anything else | 500 |

### Step 3: Trace a Reported Failure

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

## Lint

`console.log` isn't allowed in backend code. Log with `console.warn` or
`console.error`.

## Test

The error handler has its own tests, so there's no separate file to write. Cover your
errors where they're thrown:

- **Service test:** each conflict you gave a message returns it, and a missing record
  is a 404.
- **Route test:** the status code the caller gets.
