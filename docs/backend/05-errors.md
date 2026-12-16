# 5. Handle Failures

A service, hook, or route guard throws a typed error, such as
`throw new NotFoundError('User not found')`. Fastify sends every thrown error and
rejected promise to the global handler in
[errorHandler.ts](../../backend/src/common/http/errorHandler.ts), which logs it and
sends one response shape. Handlers and hooks are async, so they need no catch
block, and they never send an error response themselves.

## Choose an Error

| Error | Status | Use |
|---|---|---|
| `BadRequestError` | 400 | Invalid input, malformed JSON, or field validation with `details` |
| `UnauthorizedError` | 401 | Missing or invalid authentication |
| `ForbiddenError` | 403 | Denied capability or access |
| `NotFoundError` | 404 | Missing record or policy-required concealment |
| `ConflictError` | 409 | Conflicting state or unique constraint |
| `PayloadTooLargeError` | 413 | JSON body or uploaded file exceeds its parser limit |
| `LockedError` | 423 | Locked account or resource |
| `TooManyRequestsError` | 429 | Rate limit |
| `ServiceUnavailableError` | 503 | Database or upstream dependency unavailable |
| `InternalServerError` | 500 | Unexpected failure |

[errors.ts](../../backend/src/common/errors.ts) re-exports the standard `http-errors`
constructors under these names; use them for ordinary HTTP failures. To add service
context, attach the original cause to a fresh library error with `Object.assign`.
Do not add custom subclasses for messages or metadata. Throw `Error` instances or
standard HTTP errors; the handler does not convert strings, null, or arbitrary
objects into errors.

## Return the Right Status

We adapt [Google AIP-193](https://google.aip.dev/193) to classify errors and keep
diagnostics apart from user-facing messages, while keeping this application's JSON
response shape.

- Return a non-2xx status when an operation fails. Never turn a failed request into
  successful empty data.
- After authorization, a missing requested record returns 404; an existing
  collection with no matching items returns 200 with an empty collection. Choose
  between 403 and 404 with the [access rules](02-access.md#choose-403-or-404).
- Check required mutation results explicitly. A missing input target is 404; an
  impossible absent result after a verified, locked write is an internal error.
  Post-commit reads can race with deletion and still return 404.
- Required persistence failures propagate. Optional values, empty collections, and
  explicitly best-effort secondary work keep their successful contracts.
- Keep 4xx messages safe to show users. The frontend owns
  [user-facing wording and recovery](../frontend/02-state-and-data.md#handle-request-failures).

## Translate Constraint Violations

Declare one `<DOMAIN>_CONSTRAINTS` map at the top of each service that translates
database constraints, keyed by PostgreSQL constraint name, with the safe 409 message
for that service's operation. The [mutation scaffold](README.md#scaffold-a-feature-owner)
prints one.

| Rejection | Status | Message |
|---|---|---|
| Record still in use | 409 | `{Record} cannot be {deleted\|removed} because {reason}` |
| Duplicate | 409 | `A {record} with this {field} already exists` |

Leave missing foreign-key references to PostgreSQL. For duplicate, overlapping, or
still-in-use records, pass the map to `saveData` or `deleteData` as `constraints`.
They translate named unique, foreign-key, restrict, and exclusion violations, keep
the database error as `cause`, and rethrow other failures unchanged. Multi-record
workflows that call `transaction()` directly catch it with
`.catch(error => rethrowConstraintError(error, ROSTER_CONSTRAINTS))`.

## Classify Unknown Failures

`classifyError` in `errors.ts` normalizes failures a service has not translated. It
is not a registry of every domain failure:

- Raw unique violations (`23505`) become 409. Deadlocks (`40P01`) and serialization
  failures (`40001`) become 409 errors that ask the user to try again. Connection
  failures become 503, and unknown failures become 500.
- JSON parser failures `entity.parse.failed` (400) and `entity.too.large` (413)
  become safe application messages without the parser's raw message or the
  submitted body.
- Existing HTTP errors pass through unchanged. An empty `Error` message becomes
  `An unexpected error occurred`, with the original error kept as its cause.

Classification uses structured codes and parser metadata, never message text. If an
adapter loses that structure, fix the adapter rather than adding message guesses.
`createValidationError` builds the standard 400 with field details; middleware calls
these owners rather than constructing errors itself.

## Response Contract

Every error response has an `error` message and the request ID. Validation errors
also include field details:

```json
{
  "error": "Validation failed",
  "details": [{ "field": "email", "message": "Invalid email address" }],
  "requestId": "def-456"
}
```

Production 503 responses send `The server is temporarily unavailable. Please try
again shortly.`, and other production 5xx responses send `An unexpected error
occurred`; the library's `expose` flag does not override this. Development, test,
and 4xx responses expose the actual message.

The `/health` probe has its own contract: `{ status: 'ok'|'degraded', db:
'connected'|'unavailable' }`, with 200 or 503.

## Trace Failures

The first request hook reuses an incoming `X-Request-ID` of 1–128 ASCII letters,
digits, hyphens, or underscores, or generates a UUID. It returns the ID in the
response header and error body; use it to match a client report to the server log.

The handler logs 4xx failures with `console.warn` and 5xx failures with
`console.error`, one JSON object per request:

- `error` is the standard HTTP status label, such as `Internal Server Error`, and
  `details` is the safe explanation.
- `trace` starts with the method and path, followed by source locations, without
  Node runtime frames or query strings.
- `requestId`, `status`, and safe diagnostic identifiers and causes are included
  when present. Raw unexpected messages are logged as the generic message.

If headers were already sent, the handler logs at error severity without another
response. Outside tests, uncaught exceptions and unhandled rejections are logged and
end the process so Docker can restart it.

## Log Outside the Request

Inside a request, throw and let the handler log once; do not catch and re-log the
same error. Code outside the request flow, such as process handlers, background
cleanup, or fire-and-forget work, logs once:

- Include a stable subsystem or operation prefix and the non-sensitive identifiers
  needed to locate the operation.
- Format the error with `errorForLog` from `errors.ts`; never log the raw object.
  It keeps error classes, codes, constraint identifiers, source locations, and
  bounded nested causes, separating `name`, `status`, and `locations` from safe
  `metadata`.

Never log tokens, cookies, passwords, authorization headers, raw secrets, or
unnecessarily complete request bodies. Do not leave success-path `console.log`
tracing; correlate with the existing request ID.
