# Backend

The backend is a Fastify and TypeScript API. Zod checks each request, and
postgres.js connects to PostgreSQL.

```text
Request → sign-in, permission, and rate limit → schema → route guard → handler → service → PostgreSQL
```

## Implement a Feature

These guides follow the order you build a feature. Use each one as a reference
when you reach that layer, and skip any your change doesn't touch.

1. [Change the database](01-database.md)
2. [Define the contract](02-contracts.md)
3. [Add permissions and policies](03-permissions-and-policies.md)
4. [Write the service](04-services.md)
5. [Expose the route](05-routes.md)
6. [Handle failures](06-errors.md)

Every guide has the same four parts: **Scaffold** gives you a starting point,
**Implement** walks through the work, **Lint** lists what is checked for you, and
**Test** says what to cover.

Two lint checks apply everywhere: a scaffolded file fails until you build it, and a
test file keeps its setup first, then its tests, then its helper functions.

## Look Up

- [Shared Reference Data](reference-data.md): the option lists filters and dropdowns load
- [Authentication](auth.md): how sign-in works
