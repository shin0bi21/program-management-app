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
   [restart the backend](../local-development/setup/04-containers.md#which-command-to-use)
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
Features can sit under a product area such as `staff` or `programming`. Put shared
code in `common/` and give each additional capability its own folder. Within each
owner, use `contracts/` for `.schemas.ts`, `policies/` for `.policies.ts`,
`routes/` for `.routes.ts`, and `services/` for `.service.ts`. Read and write
services use the same suffix. Create a layer folder when it has a file to own.
Keep `.test.ts` files beside their owners and register capability routes from the
feature's route plugin.

```text
backend/src/features/<product-area>/<feature>/
├── common/
│   ├── contracts/example.schemas.ts
│   ├── policies/example.policies.ts
│   ├── routes/
│   │   ├── example.routes.ts
│   │   └── example.routes.test.ts
│   └── services/
│       ├── example.service.ts
│       └── example.service.test.ts
└── dashboard/
    ├── contracts/exampleDashboard.schemas.ts
    ├── routes/exampleDashboard.routes.ts
    └── services/
        ├── exampleDashboard.service.ts
        └── exampleDashboard.service.test.ts
```

Staff Hours places shared routes, policies, schemas, reference data, and services
in `common/`. The `calendar/`, `table/`, and `dashboard/` folders own their routes,
contracts, and services. The table, calendar, and entry writes reuse the scoped
row query in `common/services/hours.service.ts`.

ESLint checks this layout in `npm run lint` and CI. Existing layer-first folders
are exempt during migration. New capabilities use the layout above.

## Scaffold a Feature Owner

Preview a feature's shared and capability paths from the repository root:

```bash
npm run --silent scaffold:backend -- feature staff/schedules calendar table
```

The preview uses the same folder and suffix rules as ESLint. Use `--help` to list
the other read-only presets:

```bash
npm run --silent scaffold:backend -- --help
```

| Command | Prints |
|---|---|
| `test <service\|query\|policy\|route>` | Colocated Vitest cases for a write service, read service, policy, or route suite |
| `mutation <save\|update\|delete> <table>` | A data-service full save, existing-only command, or deletion |
| `reference <domain> <field>` | A labeled [reference value](reference-data.md#label-reference-values): options, contract fields, row label, and service return |

Each preset prints an outline to adapt in the owning feature. Replace its
placeholder imports, fixtures, row query, fields, values, and constraint names with the
feature's own, and keep the cases the owner needs. Mutation outlines assume a
signed-in actor and a UUID primary key.
