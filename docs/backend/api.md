# Backend API Overview

## Find an API Owner

1. Find the router mount in [backend/src/index.ts](../../backend/src/index.ts).
2. Open the router in [backend/src/routes/](../../backend/src/routes/) to find
   the HTTP method, relative path, and middleware. Combine the mount and relative
   path to get the endpoint URL.
3. Read the route's validation schema for accepted input and its controller for
   the response. Follow the controller to the service for business rules.

For frontend callers, see [API Adapters](../frontend/02-state-and-data.md#api-adapters)
and [Preferences](../frontend/03-preferences.md).

## Shape Full-Record Routes

| Route | Purpose |
|---|---|
| `POST /` | Create a record through `set<Domain>` |
| `PUT /:id` | Replace an existing record through `set<Domain>`; unknown IDs are 404 |
| `PATCH /:id` | Change only the supplied fields, such as a calendar move |

Both full-record routes share one `set<Domain>Schema` body and one
`handleSet<Domain>` controller. `PUT /:id` validates `<domain>ParamsSchema`
before the body schema. Routers with nested paths name the parameter after the
record, such as `/:programId`. Follow the service flow in
[Save a Full Record](services.md#save-a-full-record).

Write controllers as exported `const` arrow functions with a JSDoc contract:

```ts
/**
 * Creates a task on POST or replaces the supplied ID on PUT; unknown IDs are 404.
 * @example handleSetTask(req, res) // 201 on create, 200 on update
 */
export const handleSetTask = async (req: Request, res: Response) => {
  const { id } = req.params;
  res.status(id ? 200 : 201).json(await setTask(req.body as SetTaskInput, (req as AuthRequest).user!, id));
};
```
