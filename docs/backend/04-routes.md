# 4. Expose the Route

A route is the API's front door. It checks who is calling, validates what they
sent, and hands the request to one service function.

This guide walks you through choosing the URL, adding each route, and registering
it. The scaffold already created a route file with create, edit, and delete
routes.

:::note[Common patterns]
This guide covers the common patterns: read, write, and upload routes. Your
feature may need something outside them. When it does, start from the closest
pattern here and keep its rules, and check with the team before adding a new
one.
:::

## Step 1: Choose the Method and Path

Match each service function to a route:

| Route | Service function | Responds with |
|---|---|---|
| `GET /` | `get<Domain>TableData(user, query)` | 200 and one page of the table |
| `POST /` | `set<Domain>(body, user)` | 201 and the new record |
| `PATCH /:id` | `set<Domain>(body, user, id)` | 200 and the record; updates only the fields sent |
| `PUT /:id` | `set<Domain>(body, user, id)` | 200 and the record; replaces every field |
| `PUT /:id/<part>` | `set<Domain><Part>` | 200; replaces a whole list, such as `/youth/:id/contacts` |
| `PATCH /:id/<change>` | `set<Domain><Change>` | 200; one change with its own rules, such as `/:id/status` |
| `DELETE /:id` | `delete<Domain>` | 204 and no body |

- A feature's table is always `GET /`, with its schema named
  `<domain>TableQuerySchema`. Give its other reads a named path, such as
  `/calendar` or `/assigned`.
- Use `PATCH /:id` for normal edits; it leaves fields the user didn't touch
  alone.
- A `PATCH /:id/<change>` body carries the new value (`{ status: 'closed' }`), so
  sending it twice has the same result.
- In nested paths, name the parameter after its record, such as `/:programId`.

## Step 2: Add the Route

Every route runs through the same stages, in this order:

1. **`preValidation`** checks the caller: `authenticate`, then
   `requirePermission(...)`, then a rate limit from `app.limits` (`general`,
   `auth`, `strict`, or `passwordReset`).
2. **`schema`** validates the URL parameters, query, and body against the
   contract.
3. **`preHandler`** runs guards that check the specific record in the request.
4. **The handler** calls one service function and returns its result.

Add your route, then continue to [Step 3](#step-3-register-the-routes):

- [Read or Write Route](#read-or-write-route)
- [Upload Route](#upload-route)

### Read or Write Route

```ts
const taskRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:tasks'), app.limits.general];

  app.post('/', { preValidation: write, preHandler: taskAssigneeGuard, schema: setTaskSchema }, async (request, reply) => (
    reply.code(201).send(await setTask(request.body, request.user))
  ));
  app.patch('/:id', {
    preValidation: write,
    preHandler: taskAssigneeGuard,
    schema: {
      ...taskParamsSchema,
      body: setTaskSchema.patchBody,
      response: { 200: setTaskSchema.response[200] },
    },
  }, request => (
    setTask(request.body, request.user, request.params.id)
  ));
};
```

- `request.body`, `request.params`, and `request.query` are already validated and
  typed by the schema; `request.user` comes from `authenticate`.
- Public routes, such as the homepage, leave out `authenticate` but keep a rate
  limit.

### Upload Route

Call `readUpload(request, schema.body)` from `common/http/fileUpload.ts` in the
handler. It reads the multipart `file` field, rejects files over 15 MB, and
validates the other form fields. Create the upload with a multipart `POST` and
edit its details with a JSON `PUT`, as `homepage.routes.ts` does.

## Step 3: Register the Routes

1. **A new feature:** register its route plugin in `backend/src/app.ts` with its
   URL prefix, such as `/api/budgets`.
2. **A new capability** (table, calendar, dashboard): register its plugin from the
   feature's `common/routes/` plugin.
3. **A new guard:** write it as an async function that throws a typed error, in
   the feature's `policies/` file, or `common/policies/` when several features use
   it.

To find an existing route, look up its prefix in `app.ts` and follow the
registrations down to the method and path.
