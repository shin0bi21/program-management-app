# Backend

The backend is a Fastify 5 and TypeScript HTTP API. Zod route schemas validate
request input through `fastify-type-provider-zod`, and postgres.js connects
services to PostgreSQL.

```text
HTTP request → hooks (auth, permission, limiter) → schema → route guards → handler → service → PostgreSQL
                                                                                  ↘ report renderer → PDF
```

Routes depend on policies and services; services never depend on routes.

## Development Flow

Make a backend change in this order. Each step has one guide.

1. Define the contract: stored data, invariants, who may act on which records,
   API shapes, and important failures.
2. [Change the database](01-database.md) when persistence changes.
3. [Control access](02-access.md) with a permission and, when access depends on
   the record, a policy.
4. [Write the service](03-services.md) that owns the SQL, business rules, and
   transactions.
5. [Expose the route](04-routes.md) with its schema, hooks, and guards.
6. [Handle failures](05-errors.md) with typed errors and safe messages.
7. [Test the change](06-testing.md) beside its owner, then
   [restart the backend](../local-development/04-containers.md#which-command-to-use)
   and run the focused runner.

Shared filter and selector lookups follow [Reference Data](reference-data.md).
Google API scripts follow [Google Integrations](integrations/google.md).

## Layers

| Path | Owns |
|---|---|
| `backend/src/app.ts` | Plugins (helmet, CORS, cookies, multipart, rate limits), request IDs, schema compilers, the health check, the not-found and error handlers, and route registration |
| `backend/src/index.ts` | Listening and the process lifecycle |
| `backend/src/common/http/` | Auth hooks, rate limiters, multipart uploads, file replies, and the error handler |
| `backend/src/common/policies/` | Shared SQL scope helpers, program access checks, and shared route guards |
| `backend/src/common/services/` | The data service (transactions and record saves), cursor pagination, uploads, and reference options |
| `backend/src/common/db/` | The shared PostgreSQL client |
| `backend/src/common/contracts/` | Schemas and validators shared across features |
| `backend/src/common/errors.ts` | Typed errors, failure classification, and safe diagnostics |
| `backend/src/common/types/` | Runtime-independent contracts and generated database types |
| `backend/src/common/test/` | Test environment, setup, database helpers, auth tokens, and shared fixtures; excluded from builds |
| `backend/src/features/` | One folder per page, laid out below |
| `backend/db/` | Schema and data migrations, the migration runner, and seed scripts |
| `backend/integrations/` | Script-only external API utilities |

## Feature Structure

Each feature owns its routes, policies, services, and
[contracts](../coding-standards/typescript-contracts.md#shared-contracts).
Features can sit under a product area such as `staff` or `programming`. Services
break down by page component, matching the frontend's `components/` folders.

```text
backend/src/features/<product-area>/<feature>/
├── example.permissions.ts      # the feature's permission names
├── contracts/
│   ├── example.schemas.ts      # request validation, response schemas, and inferred types
│   └── example.schemas.test.ts
├── routes/
│   ├── example.routes.ts       # endpoints: hooks, schema, handler
│   └── example.routes.test.ts  # HTTP wiring: auth, guards, validation, status codes
├── policies/
│   ├── example.policies.ts     # route guards owned by this page
│   └── example.policies.test.ts
└── services/
    ├── exampleRowQuery.ts      # canonical row projection, filters, and read scope
    ├── exampleService.ts       # record reads, saves, focused commands, and deletion
    ├── exampleReferenceData.ts # the feature's own option lists
    ├── calendar/exampleCalendarService.ts
    ├── table/exampleTableService.ts
    ├── dashboard/exampleDashboardService.ts
    ├── modal/exampleModalService.ts
    └── shared/                 # technical helpers several services use
```

For example, Staff Hours has `services/calendar/`, `services/table/`,
`services/dashboard/`, and `services/modal/`, matching `HoursCalendar`,
`HoursTable`, `HoursDashboard`, and `HoursModal`. A query several components share
stays at the top of `services/`, and pure calculations go in `<purpose>Utils.ts`.

## Scaffold a Feature Owner

From the repository root, list the presets:

```bash
npm run --silent scaffold:backend -- --help
```

| Command | Prints |
|---|---|
| `test <service\|query\|policy\|route>` | Vitest cases for a service, query, policy, or route suite |
| `mutation <save\|update\|delete> <table>` | A data-service full save, existing-only command, or deletion |
| `reference <domain> <field>` | A labeled [reference value](reference-data.md#label-reference-values): options, contract fields, row label, and service return |

Each preset prints an outline to adapt in the owning feature. Replace its
placeholder imports, fixtures, row query, fields, values, and constraint names with the
feature's own, and keep the cases the owner needs. Mutation outlines assume a
signed-in actor and a UUID primary key.
