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

Make a backend change in this order:

1. Define the contract: stored data, who may act on which records, API shapes,
   and expected failures.
2. Scaffold the feature or capability with `npm run scaffold:backend`.
3. [Change the database](01-database.md).
4. [Add permissions and policies](02-permissions-and-policies.md).
5. [Write the service](03-services.md).
6. [Expose the route](04-routes.md).
7. [Handle failures](05-errors.md).
8. [Test the change](06-testing.md).

Filter and selector options follow [Reference Data](reference-data.md); Google
API scripts follow [Google Integrations](integrations/google.md). Sign-in is built
in; [Authentication](auth.md) explains how it works.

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
| `backend/src/common/test/` | Test environment, setup, database helpers, test sessions, and shared fixtures; excluded from builds |
| `backend/src/features/` | One folder per page, laid out below |
| `backend/db/` | Schema and data migrations, the migration runner, and seed scripts |
| `backend/integrations/` | Script-only external API utilities |

## Feature Structure

Each feature owns its routes, policies, services, and contracts. Put shared
code in `common/` and give each additional capability its own folder, with a layer
folder only when it has a file to own. A standalone feature with a single part,
such as `auth/`, holds its layer folders directly. Product areas such as `staff`
are a fixed list in the architecture file below; add one there before using it.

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

[scripts/architecture/backend.ts](../../scripts/architecture/backend.ts) defines
this layout; ESLint and the backend scaffold both read it.

## Scaffold a Feature Owner

The backend scaffold creates new feature and capability skeletons, and prints
mutation and reference-value outlines. It never edits existing
files. Its help is the command reference:

```bash
npm run --silent scaffold:backend -- --help
```

Unfinished parts throw until built and fail lint, and each stub names the Tasks
file to build it like. Define the contract stub first, then fill in the rest by
working through steps 3–8 of the flow.
Outlines assume a signed-in actor and a UUID primary key.
