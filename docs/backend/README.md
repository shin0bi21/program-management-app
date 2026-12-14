# Backend

The backend is a Fastify 5 and TypeScript HTTP API. Zod route schemas validate request input through `fastify-type-provider-zod`, postgres.js connects services to PostgreSQL, and each layer has one direction of responsibility.

```text
HTTP request → hooks (auth, permission, limiter) → schema → route guards → handler → service → PostgreSQL
                                                                                  ↘ report renderer → PDF
```

Routes depend on policies and services; services do not depend on routes. Handlers stay one call to a service owner and contain no business logic or SQL.

<a id="guides"></a>

## Find the Right Guide

| What are you changing? | Guide |
|---|---|
| Route ownership and request and response contracts | [API overview](api.md) |
| Shared filter and selector lookups | [Reference Data](reference-data.md) |
| Request hooks, route guards, and ordering | [Middleware](middleware.md) |
| Authentication, tokens, and RBAC | [Auth](auth.md) |
| Product access, record scope, and policy enforcement | [Authorization and Policies](authorization.md) |
| Services, commands, transactions, and report rendering | [Services](services.md) |
| Persistence and migrations | [Database](database.md) |
| Business audit events and mutation scaffolds | [Record Audited Changes](database.md#record-audited-changes) |
| Typed errors and request failures | [Errors](errors.md) |
| Backend test ownership | [Testing](testing.md) and [test scaffolds](testing.md#scaffold-a-backend-test) |
| Google integrations (Sheets, future Google APIs) | [Google](integrations/google.md) |

## Development Flow

1. Define stored data, invariants, authorized users, record scope, API shapes, and important failures.
2. Add a forward-only migration when persistence changes and regenerate database types through the migration workflow.
3. Add or change the policy when access depends on the record: a route guard for the requested target, a SQL scope helper for row queries.
4. Put SQL, business rules, transactions, locking, and external coordination in the service owner.
5. Define the route schema and compose the route with the standard [hook order](middleware.md#request-ordering).
6. Register new route plugins in `backend/src/app.ts`.
7. Verify behavior with colocated tests; related-test selection follows Vitest's import graph.
8. Restart after TypeScript changes and run the focused runner.

## Scaffold an Existing Feature

From the repository root, run `npm run --silent scaffold:backend -- --help` to list the presets. Choose [test](testing.md#scaffold-a-backend-test) for a service, query, policy, or route suite. Choose [audit](database.md#scaffold-an-audited-mutation) for a business mutation. The [backend scaffold index](../../scripts/scaffold/backend/index.ts) prints an outline to adapt in the owning feature.

## Layers

| Layer | Responsibility |
|---|---|
| `backend/src/app.ts` | Application composition: plugins, request IDs, schema compilers, health check, error handling, and route registration |
| `backend/src/index.ts` | Listening and process lifecycle |
| `backend/src/common/http/` | Auth hooks, rate limits, multipart uploads, file replies, and the error handler |
| `backend/src/common/policies/` | Shared SQL scope helpers, program access checks, and the program-cycle route guard |
| `backend/src/common/services/` | Cross-feature services: the data service (transactions and record saves), cursor pagination, uploads, and reference options |
| `backend/src/common/validation/` | Cross-feature Zod helpers for dates and query parameters |
| `backend/src/common/db/` | Shared PostgreSQL client and transaction helpers |
| `backend/src/features/` | One folder per page: `routes/`, `policies/`, `services/`, and its schemas |
| `backend/src/common/test/` | Test environment, setup, database helpers, auth tokens, and shared fixtures; excluded from builds |
| `backend/src/common/types/` | Runtime-independent contracts and generated database types |

## Feature Structure

Each feature folder matches a frontend page. Services break down by the page's components, matching the frontend's `components/` folders:

```text
backend/src/features/<product-area>/<feature>/
├── example.schemas.ts          # Zod route schemas and their inferred request types
├── routes/
│   ├── example.routes.ts       # endpoints: hooks, schema, handler
│   └── example.routes.test.ts  # HTTP wiring: auth, guards, validation, status codes
├── policies/
│   ├── example.policies.ts     # route guards owned by this page
│   └── example.policies.test.ts
└── services/
    ├── exampleService.ts       # writes shared by the page
    ├── exampleRowQuery.ts      # canonical row projection, filters, and read scope
    ├── calendar/exampleCalendarService.ts
    ├── table/exampleTableService.ts
    ├── dashboard/exampleDashboardService.ts
    └── modal/exampleModalService.ts
```

For example, Staff Hours has `services/calendar/`, `services/table/`, `services/dashboard/`, and `services/modal/`, matching `HoursCalendar`, `HoursTable`, `HoursDashboard`, and `HoursModal`. A query shared by several components stays at the top of `services/`. Group features under stable product areas such as `staff`, `programming`, `youth`, `outreach`, and `settings`. Migrations stay in `backend/db/schema/migrations/` and `backend/db/data/migrations/`.
