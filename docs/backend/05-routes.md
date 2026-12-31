# 5. Expose the Route

The service works. Now add the routes that let the frontend call it. A route
checks who is calling, validates what they sent, and hands the request to one
service function.

## Scaffold

The `feature` command already created a route stub, which registers the feature's
capabilities and names the Tasks routes to build it like, and its test file.

## Implement

### Step 1: Choose the Method and Path

Match each service function to a route:

| Route | Service function | Responds with |
|---|---|---|
| `GET /` | `get<Domain>TableData(user, query)` | 200 and one page of the table |
| `POST /` | `set<Domain>(body, user)` | 201 and the new record |
| `PUT /:id` | `set<Domain>(body, user, id)` | 200 and the record; replaces every field |
| `PUT /:id/<part>` | `set<Domain><Part>` | 200 and the record, such as `/youth/:id/contacts`; 204 when it only replaces links or marks, such as attendance |
| `PATCH /:id/<change>` | `set<Domain><Change>` | 200; one change with its own rules, such as `/:id/status` |
| `DELETE /:id` | `delete<Domain>` | 204 and no body |

- A feature's table is always `GET /`, with its schema named
  `<domain>TableQuerySchema`. Give its other reads a named path, such as
  `/calendar` or `/assigned`.
- Every edit sends the full record with `PUT /:id`, including a calendar drag, so
  creating and editing share one body schema.
- A `PATCH /:id/<change>` body carries the new value (`{ status: 'closed' }`), so
  sending it twice has the same result.
- In nested paths, name the parameter after its record, such as `/:programId`.

### Step 2: Add the Route

Every route runs through the same stages, in this order:

1. **`preValidation`** checks the caller: `authenticate`, then
   `requirePermission(...)`, then a rate limit from `app.limits` (`general`,
   `auth`, `strict`, or `passwordReset`).
2. **`schema`** validates the URL parameters, query, and body against the
   contract.
3. **`preHandler`** runs guards that check the specific record in the request.
4. **The handler** calls one service function and returns its result.

A read or write route looks like this:

```ts
const taskRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:tasks'), app.limits.general];

  app.post('/', { preValidation: write, schema: setTaskSchema }, async (request, reply) => (
    reply.code(201).send(await setTask(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...taskParamsSchema, ...setTaskSchema } }, request => (
    setTask(request.body, request.user, request.params.id)
  ));
};
```

- `request.body`, `request.params`, and `request.query` are already validated and
  typed by the schema; `request.user` comes from `authenticate`.
- Public routes, such as the homepage, leave out `authenticate` but keep a rate
  limit.

**When the path starts with a program or session,** check that the user can reach
that record before the handler runs. Pass its guard as the `preHandler`:

```ts
app.put('/:programId/cycles/:cycleId/enrollments', { preValidation: write, preHandler: programAccessRouteGuard, schema }, handler);
```

**Upload routes** call `readUpload(request, schema.body)` from
`common/http/fileUpload.ts` in the handler. It reads the multipart `file` field,
rejects files over 15 MB, and validates the other form fields. Create the upload with a multipart `POST` and
edit its details with a JSON `PUT`, as `homepage.routes.ts` does.

### Step 3: Register the Routes

1. **A new feature:** register its route plugin in `backend/src/app.ts` with its
   URL prefix, such as `/api/budgets`.
2. **A new capability** (table, calendar, dashboard): register its plugin from the
   feature's `common/routes/` plugin.

To find an existing route, look up its prefix in `app.ts` and follow the
registrations down to the method and path.

## Lint

- `preValidation` checks sign-in before permission, and ends with a rate limit.
- Every route has a schema, except `DELETE`.
- A `DELETE` returns 204 with no body.

## Test

Build the app with `buildApp()` and send requests with `app.inject()`, in
`<feature>.routes.test.ts` beside the routes.

| Stage | Check |
|---|---|
| Permission | A user without it is rejected |
| Validation | A malformed ID and an invalid body are rejected |
| Guard | One request each guard should reject |
| Response | The status code and body |

The auth route tests already check that every route rejects signed-out users.

**Example:** [task.routes.test.ts](../../backend/src/features/staff/tasks/common/routes/task.routes.test.ts)
