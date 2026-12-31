# Backend

The backend is a Fastify 5 and TypeScript HTTP API. Zod route schemas validate
request input through `fastify-type-provider-zod`, and postgres.js connects
services to PostgreSQL.

```text
HTTP request → hooks (auth, permission, limiter) → schema → route guards → handler → service → PostgreSQL
```

Routes depend on policies and services; services never depend on routes.

## Development Flow

Make a backend change in this order:

1. [Scaffold the feature or capability](#scaffold-a-feature-owner).
2. [Define the contract](#define-the-contract).
3. [Change the database](01-database.md).
4. [Add permissions and policies](02-permissions-and-policies.md).
5. [Write the service](03-services.md).
6. [Expose the route](04-routes.md).
7. [Handle failures](05-errors.md).

Each guide ends with the tests for that layer. The guides cover the common cases.
When your feature needs something else, start from the closest one and check with
the team before adding a new pattern.

Filter and selector options follow [Reference Data](reference-data.md); Google
API scripts follow [Google Integrations](integrations/google.md). Sign-in is built
in; [Authentication](auth.md) explains how it works.

## Define the Contract

A contract is a feature's `contracts/<name>.schemas.ts` file. It says what each
route accepts and returns, and both the backend and frontend take their types from
it. The scaffold creates it as a stub for you to fill in.

1. **Describe the record** once, as the row query returns it. Every read and save
   sends that same shape.
2. **Describe each request** with its rules and error messages. The form uses the
   same rules, so users see the same messages.
3. **Clean up input here**, such as trimming text or turning blanks into `null`, so
   both sides save the same value. Match the database's length limits and checks.
4. **Send dates as text:** `YYYY-MM-DD` for a calendar date, `HH:mm` for a clock
   time, and an ISO timestamp for a moment something happened. Never convert a
   calendar date or clock time between timezones.
5. **List a `response` for every route that returns JSON.** Fields it doesn't list
   aren't sent.
6. **Export the types** with `z.infer`. Neither side writes its own type for API data.
7. **Test each rule once**, in `<name>.schemas.test.ts` beside the contract.

See [task.schemas.ts](../../backend/src/features/staff/tasks/common/contracts/task.schemas.ts).
Rules shared by several features live in `backend/src/common/contracts/`.

## Write a Test

These apply to every layer:

1. **Put it beside the file it tests.** Set up shared data first, then the tests,
   then helper functions.
2. **Use the real test database.** Create records with the fixtures in
   `backend/src/common/test/`, and anything else with the `sql` client from its
   `db.ts`. Remove what each test created.
3. **Create values a mock needs with `vi.hoisted`**, because mocks run before the
   rest of the file.

CI runs the tests when you open a pull request.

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
file to build it like. Fill in the contract first, then work through steps 3–7 of
the flow.
Outlines assume a signed-in actor and a UUID primary key.
