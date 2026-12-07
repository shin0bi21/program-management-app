# Backend Middleware

The backend runs on Fastify. Reusable request-chain behavior lives in plugins and route hooks: they authenticate a request, require an endpoint capability, limit traffic, validate input, guard a record's scope, parse an upload, attach a request ID, or normalize failures. Business rules, SQL, transactions, and audit behavior stay in services.

## Ownership

| Owner | Responsibility |
|---|---|
| `backend/src/app.ts` | Register plugins (helmet, CORS, cookies, multipart, rate limits), request IDs, schema compilers, the not-found and error handlers, and route plugins |
| `backend/src/index.ts` | Build the app, listen, and own process lifecycle |
| `backend/src/features/<area>/<feature>/routes/<feature>.routes.ts` | Declare each endpoint's hooks, schema, and handler |
| `backend/src/common/http/authHooks.ts` | Verify access tokens, attach `request.user`, and require endpoint permissions |
| `backend/src/common/http/rateLimits.ts` | Create the shared general, auth, strict, and password-reset limiters exposed as `app.limits` |
| `backend/src/common/http/fileUpload.ts` | Read the standard single `file` upload with its fields and translate parser failures into typed errors |
| `backend/src/common/http/errorHandler.ts` | Map schema failures to field details, log classified failures, and serialize the canonical error response |
| `backend/src/common/policies/` | Shared SQL scope helpers, program access checks, and the program-cycle route guard |
| `backend/src/features/**/policies/<feature>.policies.ts` | Route guards owned by one feature |

Do not put business logic in a hook because several routes need it. Extract it to a service so HTTP composition does not become the application owner.

## Request Ordering

Fastify runs each request through fixed phases:

1. `onRequest`: the request ID is assigned from a valid `X-Request-ID` header or a new UUID and echoed on the response.
2. Body parsing: JSON bodies above 20 KB fail with 413; a route may raise its own `bodyLimit`.
3. `preValidation`: `authenticate`, then `requirePermission(...)` or `requireAnyPermission(...)`, then the route's limiter from `app.limits`.
4. Schema validation: Zod `params`, `querystring`, and `body` schemas replace the request values with parsed output.
5. `preHandler`: record-scope guards, which read the validated `request.params`, `request.query`, or `request.body`.
6. The handler calls one service owner and returns the successful response.
7. Thrown errors and unmatched paths reach `handleError`, the only owner of error responses.

Authentication and permission checks therefore run before validation, so an unauthenticated or unauthorized request never learns which inputs are valid. Public routes omit authentication intentionally but still apply a limiter.

## Route Example

Keep the route a readable declaration of the HTTP contract:

```ts
const hoursRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:hours'), app.limits.general];

  app.post('/', { preValidation: write, preHandler: hoursBodyStaffGuard, schema: createHoursSchema }, async (request, reply) => (
    reply.code(201).send(await setHours(request.body, request.user))
  ));
};
```

`request.body`, `request.query`, and `request.params` are typed from the route schema, and `request.user` from the auth hooks. Handlers need no casts, wrappers, or controllers.

Single-file endpoints call `readUpload(request, schema.body)` in the handler. It accepts the multipart field `file`, enforces the 15 MB limit, and validates the remaining fields with the same field-detail errors as schema validation. Services remain responsible for allowed file types and other domain rules.

## Adding or Changing Hooks

1. Decide whether the behavior is application-wide (register it in `app.ts`) or endpoint-specific (attach it in the owning route).
2. Put a reusable hook in `backend/src/common/http/`. Put a record-scope guard in the feature's `policies/<feature>.policies.ts`, or in `backend/src/common/policies/` when several features share it.
3. Write guards as async functions that take the request and throw a typed error. Fastify waits for them; a synchronous hook that never calls `done` stalls the request.
4. Reuse typed errors and the global error path. Never send a failure response from a hook or handler.
5. Preserve authentication, permission, limiter, validation, guard, and handler order.
6. Register a new route plugin in `backend/src/app.ts` with its URL prefix; route tests build the same app through `buildApp()`.

Authentication and permission internals are documented in [Auth](auth.md). Record scope is documented in [Authorization and Policies](authorization.md).
