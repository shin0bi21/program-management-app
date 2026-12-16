# 4. Expose the Route

A route declares the HTTP contract: its hooks, schema, record guards, and one
handler. Business rules, SQL, and transactions stay in
[services](03-services.md). Do not move business logic into a hook because several
routes need it; extract it to a service.

## Find a Route

1. Find the route plugin's URL prefix in [backend/src/app.ts](../../backend/src/app.ts).
2. Open the feature's `routes/<feature>.routes.ts` under
   [backend/src/features/](../../backend/src/features/) for the HTTP method,
   relative path, hooks, and guards. The prefix and relative path form the URL.
3. Read the route's schema in `<feature>.schemas.ts` for accepted input, then follow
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

| Route | Purpose |
|---|---|
| `POST /` | Create a record through `set<Domain>` |
| `PUT /:id` | Replace an existing record through `set<Domain>`; unknown IDs are 404 |
| `PATCH /:id` | Change only the supplied fields, such as a calendar move |

Both full-record routes share one `set<Domain>Schema` body and one service call;
`PUT /:id` combines `<domain>ParamsSchema` with it. Nested paths name the parameter
after the record, such as `/:programId`. The service follows
[Save a Full Record](03-services.md#save-a-full-record).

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
};
```

`request.body`, `request.query`, and `request.params` are typed from the route
schema, and `request.user` from the auth hooks. Handlers need no casts, wrappers,
or controllers.

## Accept an Upload

Single-file endpoints call `readUpload(request, schema.body)` from
[fileUpload.ts](../../backend/src/common/http/fileUpload.ts) in the handler. It
accepts the multipart field `file`, enforces the 15 MB limit, and validates the
remaining fields with the same field-detail errors as schema validation. Services
own allowed file types and other domain rules.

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
