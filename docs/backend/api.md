# Backend API Overview

## Find an API Owner

1. Find the route plugin's URL prefix in [backend/src/app.ts](../../backend/src/app.ts).
2. Open the feature's `routes/<feature>.routes.ts` under [backend/src/features/](../../backend/src/features/)
   to find the HTTP method, relative path, hooks, and guards. Combine the prefix
   and relative path to get the endpoint URL.
3. Read the route's schema in `<feature>.schemas.ts` for accepted input, then
   follow the handler to the service for business rules and the response.

For frontend callers, see [API Adapters](../frontend/02-state-and-data.md#api-adapters)
and [Preferences](../frontend/03-preferences.md).

## Shape Full-Record Routes

| Route | Purpose |
|---|---|
| `POST /` | Create a record through `set<Domain>` |
| `PUT /:id` | Replace an existing record through `set<Domain>`; unknown IDs are 404 |
| `PATCH /:id` | Change only the supplied fields, such as a calendar move |

Both full-record routes share one `set<Domain>Schema` body and one service
call. `PUT /:id` combines `<domain>ParamsSchema` with the body schema. Routes
with nested paths name the parameter after the record, such as `/:programId`.
Follow the service flow in [Save a Full Record](services.md#save-a-full-record).

Write each handler as one service call; status codes other than 200 are set on the reply:

```ts
app.post('/', { preValidation: write, preHandler: taskAssigneeGuard, schema: setTaskSchema }, async (request, reply) => (
  reply.code(201).send(await setTask(request.body, request.user))
));
app.put('/:id', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskSchema } }, request => (
  setTask(request.body, request.user, request.params.id)
));
```
