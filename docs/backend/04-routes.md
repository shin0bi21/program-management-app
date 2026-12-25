# 4. Expose the Route

A route declares the HTTP contract: its hooks, schema, record guards, and one
handler. Business rules, SQL, and transactions stay in
[services](03-services.md). Do not move business logic into a hook because several
routes need it; extract it to a service.

## Find a Route

1. Find the route plugin's URL prefix in [backend/src/app.ts](../../backend/src/app.ts).
2. Open the registered route file under [backend/src/features/](../../backend/src/features/).
   Follow any capability plugin registration to the HTTP method, relative path,
   hooks, and guards. The prefix and relative path form the URL.
3. Read the route's `<name>.schemas.ts` in its feature or capability's `contracts/`
   ([shared contracts](../coding-standards/typescript-contracts.md#shared-contracts))
   for accepted input, then follow
   the handler to the service for business rules and the response.

Frontend callers follow [API Adapters](../frontend/02-state-and-data.md#api-adapters).

## Follow the Request Order

Fastify runs each request through fixed phases:

1. `onRequest`: the [request ID](05-errors.md#trace-failures) is assigned and echoed.
2. Body parsing: JSON bodies above 20 KB fail with 413; a route may raise its own
   `bodyLimit`.
3. `preValidation`: `authenticate`, then `requirePermission(...)` or
   `requireAnyPermission(...)` from
   [authHooks.ts](../../backend/src/common/http/authHooks.ts), then the route's
   limiter from `app.limits` ([rateLimits.ts](../../backend/src/common/http/rateLimits.ts):
   `general`, `auth`, `strict`, and `passwordReset`).
4. Schema validation: Zod `params`, `querystring`, and `body` schemas replace the
   request values with parsed output.
5. `preHandler`: [record guards](02-access.md#put-authority-in-one-place), which read
   the validated `request.params`, `request.query`, or `request.body`.
6. The handler calls one service and returns the successful response.
7. Thrown errors and unmatched paths reach [the error handler](05-errors.md), the
   only owner of error responses.

Authentication and permission checks run before validation, so an unauthenticated
or unauthorized request never learns which inputs are valid. Public routes omit
authentication deliberately but still apply a limiter.

## Shape Full-Record Routes

Name every write `set…`; the HTTP method says what it changes. Adding and editing
a record differ only by the ID.

| Route | Service | Purpose |
|---|---|---|
| `POST /` | `set<Domain>(body, user)` | Create a record; responds 201 |
| `PATCH /:id` | `set<Domain>(body, user, id)` | Update only the fields sent (default for single-record saves and calendar drags); unknown IDs are 404 |
| `PUT /:id` | `set<Domain>(body, user, id)` | Replace an entire record when partial updates are not appropriate; unknown IDs are 404 |
| `PUT /:id/<part>` | `set<Domain><Part>` | Replace a complete sub-list, such as `PUT /youth/:id/contacts` |
| `PATCH /:id/<change>` | `set<Domain><Change>` | Set one part of a record when it needs its own contract, transition guard, or side effects, such as `PATCH /:id/status` |
| `DELETE /:id` | `delete<Domain>` | Remove a record; responds 204 with no body |

`POST /` and `PATCH /:id` (or `PUT /:id`) share one `set<Domain>Schema` and one
service call; `PATCH /:id` validates `set<Domain>Schema.patchBody` (derived via
`<domain>Fields.partial()` before any `.refine()`, since Zod v4 forbids
`.partial()` on refined object schemas) with at least one key so `POST` still
requires a full record while partial edits keep omitted fields unchanged. Nested
paths name the parameter after the record, such as `/:programId`. The service
follows [Save a Full Record](03-services.md#save-a-full-record).

A `PATCH` combines `<domain>ParamsSchema` with a `set<Domain><Change>Schema` body
that carries the new value, such as `{ status: 'inactive' }`. Never toggle the
saved value: `PUT` and `PATCH` must leave the record unchanged when a request
repeats. Keep `POST` for creates and for commands that are not record writes, such
as signing in or rendering a report.

Write each handler as one service call, and set status codes other than 200 on the
reply:

```ts
const taskRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:tasks'), app.limits.general];

  app.post('/', { preValidation: write, preHandler: taskAssigneeGuard, schema: setTaskSchema }, async (request, reply) => (
    reply.code(201).send(await setTask(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskSchema } }, request => (
    setTask(request.body, request.user, request.params.id)
  ));
  app.delete('/:id', { preValidation: write, schema: taskParamsSchema }, async (request, reply) => {
    await deleteTask(request.params.id, request.user);
    return reply.code(204).send();
  });
};
```

A delete returns a body only when the frontend reads one, such as the program
cycles a session delete changes.

A read route may reuse another feature's query service when both share the same
grouped read owner: `GET /programs/:programId/cycles/:cycleId/attendance` calls
`getAttendance` from
[youthAttendance.service.ts](../../backend/src/features/youth/attendance/services/youthAttendance.service.ts)
so grouped attendance queries live in one place.

`request.body`, `request.query`, and `request.params` are typed from the route
schema, and `request.user` from the auth hooks. Handlers need no casts, wrappers,
or controllers.

## Accept an Upload

Single-file endpoints call `readUpload(request, schema.body)` from
[fileUpload.ts](../../backend/src/common/http/fileUpload.ts) in the handler. It
accepts the multipart field `file`, enforces the 15 MB limit, and validates the
remaining fields with the same field-detail errors as schema validation. The route
schema still declares the response, such as `schema: { response: setHomepageImageSchema.response }`. Services
own allowed file types and other domain rules.

Multipart uploads are an exception to the single `set<Domain>` write pattern:
`createHomepageImage` and `createSessionAttachment` keep separate multipart
`POST` create handlers alongside JSON metadata `PUT` edits (`setHomepageImage`
and `setSessionAttachment`) because creating uploads a binary file while editing
only updates metadata.

## Add a Route Plugin or Hook

1. Register a new route plugin in `backend/src/app.ts` with its URL prefix; route
   tests build the same app through `buildApp()`.
2. Decide whether a new hook is application-wide (register it in `app.ts`) or
   endpoint-specific (attach it in the owning route).
3. Put a reusable hook in `backend/src/common/http/`. Put a record guard in the
   feature's `policies/<feature>.policies.ts`, or in `backend/src/common/policies/`
   when several features share it.
4. Write guards as async functions that take the request and throw a typed error.
   Fastify waits for them; a synchronous hook that never calls `done` stalls the
   request.
5. Throw typed errors; never send a failure response from a hook or handler.
6. Preserve the [request order](#follow-the-request-order).
