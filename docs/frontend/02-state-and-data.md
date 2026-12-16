# State and Data

## Choose the State Owner

Choose by lifetime and who changes the value. Use [Ownership](01-ownership.md) for file placement.

| Value | Owner | Examples |
|---|---|---|
| Backend data | Focused TanStack Query hook or calendar buffer | rows, records, options, totals |
| A temporary choice shared by page children | Route page or focused page hook | selected row, open modal target |
| An unfinished form value | Modal or form workflow | fields, validation, submission state |
| A live value that should not trigger rendering | Ref inside the behavior that uses it | drag session, pending request identifier |
| Saved preferences | [Preferences](03-preferences.md) | account search and filters (`useAccountPreferences`), device view and table preferences (`useViewPreference`, `useTablePreferences`) |

## Separate Page Controls from View Data

1. Obtain one typed `appliedFilters` object from the page preference hook using the [page preferences contract](03-preferences.md#expose-page-preferences). It includes applied page search and normalized filter fields.
2. Supply it directly to every table and calendar after preferences are ready. Keep the draft search input separate from submitted, saved search.
3. Let each view add pagination or visible range and consume page-owned sorting for its request.
4. Keep page-wide reference data with the page and collection queries with the consuming view.

### Share Reference Lookups

- Put shared filter and selector lookups in `common/features/referenceData`:
  `api/referenceData.api.ts` owns projection types and serialization, and
  `hooks/useReferenceData.ts` owns query keys and forwards cancellation. The
  backend [reference-data contract](../backend/reference-data.md) owns each
  lookup's projection and permissions.
- Give each shared lookup one projection, API adapter, and query key. Keys include
  `assignedOnly` for programs and `feature` for staff, and internal-inclusive
  program lookups keep their own entries; these results never share a cache entry.
- Map reference rows to `{ id, label }` once when supplying option controls, using
  Program/Cycle `title` or Staff/School `name`. Keep reference rows intact in the
  cache, including cycle date bounds. Persist and submit selections as IDs, then
  look up records when other fields are needed.
- Compose shared lookups and feature-owned choices, such as Task statuses, in page
  reference-data hooks (`use<Domain>ReferenceData`), with loading and error state
  per source. Do not fetch shared data through another page's API adapter.
- Keep full workflow records with their feature instead of expanding shared label projections.
- Reconcile shared lookups after mutations: use a response that contains the
  complete projection, and otherwise invalidate the shared query. Cycle create and
  edit responses include the canonical `state`, so Programs updates both the cycle
  table and loaded cycle choices from them. Program edits invalidate shared program
  labels and Sessions scheduling references, and school edits reconcile the school
  cache. Account identity and status edits invalidate staff references; assignment
  edits also invalidate assigned program labels and Sessions scheduling references.
- Keep a failed lookup distinct from a successful empty one, and do not erase saved
  filter IDs because a source failed. Sessions, Tasks, and Hours require cycle
  bounds before querying their table or calendar; a failed source, even with cached
  rows, must not trigger an unbounded collection request. An empty cycle selection
  means all available cycles; a successful empty cycle lookup means no calendar
  range is available.

## Fetch Remote Data

```text
component → focused query hook → typed feature API → centralized HTTP client
```

1. Let the query hook own loading, failure, and cached server data.
2. Include every backend filter, search, sort, selection, and date input in the query key.
3. Forward cancellation through the API adapter to the HTTP client.
4. Keep cancellation and timeouts active through response-body consumption, including errors and downloads.

### Record Field Names

Follow [Dates and Times](../workflows/date-and-time.md) for business-date and
clock-time shapes, input values, formatting, and event-timestamp boundaries.
Calendar dates, including period bounds and navigation anchors, stay as
`YYYY-MM-DD` strings; use `getDate` for local today.

Use `programId` and `cycleId` for related record identifiers, with `program` and
`cycle` for their display values. Use the same fields in backend projections,
API responses, queries, tables, and calendars. A Program or Cycle record
itself keeps its own `id` and `title`. Keep display labels out of identifier fields.

### API Adapters

- Own endpoint paths, HTTP methods, request/response contracts, serialization, and boundary normalization.
- Place every `*.api.ts` (and `.api.test.ts`) inside a colocated `api/` directory: page-shared endpoints and filter serializers (`apply<Domain>Filters`) in `api/<page>.api.ts`, view-, modal-, and dashboard-exclusive endpoints in `components/<Owner>/api/<owner>.api.ts`, and shared feature endpoints in `common/features/<Feature>/api/<feature>.api.ts`.
- Accept `opts?: RequestOptions` on read adapters for cancellation (pass `opts: RequestOptions | undefined` before `pagination` on cursor-list reads; mutations omit `opts`) and keep browser DOM helpers (such as file downloads) in `utils/`.
- Send all requests through the centralized HTTP client.
- Use the domain's `set<Domain>` adapter for ordinary create and edit flows when its API supports an ID-based upsert: omit the ID to create, and supply the existing ID to update. A focused calendar change can send only its changed fields through that same adapter; preserve separate command endpoints when they enforce distinct lifecycle rules. Follow the backend [save contract](../backend/03-services.md#save-a-full-record).
- Detach a departing caller from shared re-login without cancelling authentication for other callers.

### Cursor Tables

1. Use a list-only query-key prefix; keep lookups, direct records, calendars, and aggregates on sibling keys.
2. Fetch through [useInfiniteListQuery](../../frontend/src/query/hooks/useInfiniteListQuery.ts) with the backend owning the page size. Keep only observed lists: discard unused lists immediately and show loading instead of previous rows when filters or sorting change.
3. Let the server filter and sort before pagination.
4. Supply the active server-compatible `ordering` (with a pure `get<Domain>SortValue` helper in `use<Domain>TableData.ts`), preserving missing values as
   `null`. Shared list ordering keeps nulls last in both directions, matching the
   backend pagination contract; display placeholders do not become sort values.
5. Replace saved rows in place with the existing cursor-list cache helpers. Pass the list query directly to [Table](../../frontend/src/common/components/Table/Table.tsx), which displays loading and retry states and offers **Refresh** when an edit changes the sort order. Keep the loaded positions until the user refreshes; do not automatically reorder or refetch solely to correct sort order.

### Calendars

1. Load filtered ranges through [useDataBuffer](../../frontend/src/common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer.ts), which owns reads, retries, and cancellation.
2. Keep range membership and calendar layout separate from the complete backend record.
3. Forward its signal through the API adapter; do not duplicate ranges in an imperative query cache.
4. Key the calendar by applied filters and derived date bounds (`[appliedFilters, dateRange]`) so filter or cycle changes start a fresh buffer.
5. Keep browser-local scroll position separate through `positionStorageKey`.

### Page Data Flow

- **Query keys (`<Page>.tsx`):**
  - Define page-owned query-key constants (`<DOMAIN>_QUERY_KEY`, `<DOMAIN>_TABLE_QUERY_KEY`) once in the route and pass them down to `use<Domain>Actions`, `<Domain>Table`, and dashboards so reads and invalidations share one source of truth.
- **Reference data (`hooks/data/use<Domain>ReferenceData.ts`):**
  - Destructure the route's reference queries directly from the hook and pass them to preferences. Use names such as `staffData`, `programData`, and `cycleData` in the hook's return contract.
  - Reuse `ReferenceDataQuery<T>` per lookup. Retain refetch where the route offers retry.
  - Example: [useHoursReferenceData](../../frontend/src/pages/Staff/Hours/hooks/data/useHoursReferenceData.ts).
- **Actions (`hooks/actions/use<Domain>Actions.ts`):**
  - Own write API calls, cache/calendar (`{ upsert, remove }`) sync, modal targets, and confirmation state. Export `<Domain>Actions` from `types.ts` when multiple views (such as a table and calendar) narrow it with `Pick`; single-caller page action hooks may infer their return type and pass individual callbacks.
  - Pass `actions` to multi-view children (narrow with `Pick`; depend on picked callbacks).
  - Keep discriminated modal target types non-null (for example `{ mode: 'add' } | { mode: 'edit'; item: Domain }`) and add `| null` at the open/closed state so mounted modals never need `NonNullable<>` or `Exclude<..., null>`.
  - Wire `actions.modal` (passing `onSave`) and `actions.confirmation` in the route so the page stays layout composition.
  - Example: [types.ts](../../frontend/src/pages/Staff/Hours/types.ts), [useHoursActions](../../frontend/src/pages/Staff/Hours/hooks/actions/useHoursActions.ts), [Hours.tsx](../../frontend/src/pages/Staff/Hours/Hours.tsx).
- **Controls & selection (`hooks/preferences/`, `hooks/selection/`):**
  - Return `<Domain>Preferences` and `<Domain>Selection`. Keep `<Domain>Filters` fields non-optional so views rely on normalized preference defaults.
  - Pass `preferences={tablePreferences}` and `selection={selection}` directly to views and narrow with `Pick`.
  - Gate cycle-bounded views on a successful lookup and a valid date range. Report failed lookups in page messages and show the empty state when there is no range.
- **Table columns (`components/<Domain>Table/hooks/use<Domain>Table.tsx`):**
  - Define table columns in the table's `hooks/` directory, returning `TableColumnDef<Domain>[]` directly, and call the hook in the route so `PageContainer` and `<Domain>Table` share the same column definitions.
- **Views:** Keep each view's API adapter, query, calendar buffer (`hooks/use<Domain>CalendarData.ts`), lookup maps, and defaults inside that view.
- **Forms:** The mounted form owns its draft. The opening owner handles writes and reconciles the cache and views.

Compose collection routes in render order after hook setup. Define page messages,
the dashboard container, the body, then actions and dialogs. Keep the final return for
`PageContainer` and its sibling dialogs. Pass the table and calendar separately
when both exist. Use the route's existing layout for public and authentication pages.

```text
<Page>/
  <Page>.tsx
  types.ts
  api/<page>.api.ts
  hooks/
    actions/use<Domain>Actions.ts
    data/use<Domain>ReferenceData.ts
    preferences/use<Domain>Preferences.ts
    selection/use<Domain>Selection.ts
  components/
    <Domain>Table/
      api/<domain>Table.api.ts
      hooks/use<Domain>Table.tsx
      hooks/use<Domain>TableData.ts
    <Domain>Calendar/
      api/<domain>Calendar.api.ts
      hooks/use<Domain>CalendarData.ts
    <Domain>Modal/
      <Domain>Modal.tsx
      <Domain>Modal.test.tsx
      hooks/use<Domain>Modal.ts
      hooks/use<Domain>Modal.test.ts
      api/<domain>Modal.api.ts (when the modal owns a lookup)
    <Name>Dashboard/ (or <Domain>Dashboard/<Name>Dashboard/)
      api/<summary>.api.ts
      hooks/use<Summary>Data.ts
```

Create only the hooks the page needs. Table and calendar data hooks belong to
their components. Give each dashboard a `<Name>Dashboard` component name. Pass
the dashboards directly to `PageContainer` through `dashboardContainer`.
`PageContainer` supplies the `dashboard-container` region above the table or
calendar. Use a domain dashboard directory (`components/<Domain>Dashboard/`)
or a shared hook when dashboards share workflow state, queries, or coordination.
Each dashboard owns its private queries, defaults, reporting dates, display
configuration, and action eligibility. Keep dashboard defaults and selected
records independent of collection filters. Keep clicked-record context and selection
shared with tables, calendars, or forms at their nearest common owner and
resolve dashboard-specific fallbacks inside the dashboard.

The selected-record dashboard query flows through these owners:

```text
Page selected record / ID + queryKey
  → Dashboard (components/<Name>Dashboard/ or components/<Domain>Dashboard/<Name>Dashboard/)
  → Dashboard data hook (use<Summary>Data(selectedId, queryKey))
  → Query keyed by [...queryKey, ..., selectedId]
  → Dashboard API request for selectedId
```

The dashboard data hook receives the selected ID and page `queryKey`, includes both
in its query key, and passes the selected ID and query `AbortSignal` to its
colocated API adapter. Enable the query only when its required ID is present.
Each dashboard handles its own selection, error and empty states (`UnavailableState compact`),
and page-message reporting. Sibling dashboards share a hook when they share a
request or CRUD workflow.

- **Table:** Own the paginated query, complete returned rows, loading/retry state, and ordering.
- **Calendar:** Own range requests and the buffer of complete returned rows.
- **Dashboard:** Receive selected IDs and required page context. Query the summaries it owns and reuse supplied fields that are already available.
- **Selection and forms:** Retain the selected ID and any clicked row needed as temporary UI context. Initialize a form from supplied data for editing or empty defaults for adding. Keep its draft for the mounted form's lifetime.
- **Mutations:** Reconcile saved records with their owning queries and invalidate affected reference or summary queries. Cursor tables retain edited row positions and use the shared out-of-order notice; reload membership when filters or creation require it. Update the mounted calendar buffer or selected context when the workflow already requires it. Do not add custom submission locks, read revision, or record-store synchronization machinery.

Separate queries may cache overlapping records. Use TanStack Query's ordinary
query results and targeted invalidation to refresh their server data.

## Handle Request Failures

The backend returns [statuses and safe messages](../backend/05-errors.md#return-the-right-status);
the owning workflow chooses the user-facing wording and recovery.

- Choose wording from the HTTP status and typed details, never from backend message
  text. A status alone does not prove which related record is missing, so use
  specific wording only when the endpoint contract establishes it.
- Choose recovery by failure: validation errors identify fields to correct,
  authentication errors follow the sign-in flow, conflicts explain what needs
  refreshing or changing, and temporary service failures offer retry when safe.
- For a missing selected record, use `This <record name> is no longer available.`
  with a way back, such as “Back to leads”. For a direct link to a record whose
  prior existence is unknown, use `We couldn't find this <record name>.` See the
  [GOV.UK page-not-found pattern](https://design-system.service.gov.uk/patterns/page-not-found-pages/)
  for plain-language recovery.
- For an existing record with no children, show its normal empty state.
- Keep rejected requests distinct from successful empty results.
- Keep internal diagnostics out of user-facing copy.
- Descendant views and dashboards inside `PageContainer` report errors through `usePageMessageReporter(undefined, ...)` directly; do not drill `onMessageChange` props or store route `viewError` state.

All HTTP calls go through `apiClient`, which throws these typed errors from
`frontend/src/http/errors.ts` and `frontend/src/auth/accessToken.ts`:

| Class | When |
|---|---|
| `ApiError(status, message, details?, requestId?)` | Server returned 4xx/5xx |
| `SessionError` | A protected call cannot obtain a valid session |
| `NetworkError` | `fetch` threw — no connection |
| `RequestTimeoutError` | AbortController timeout fired |

Use `ApiError.status` for contextual presentation and
`err instanceof ApiError && err.details` for field-level validation errors.
`getErrorMessage(err, fallback)` extracts a message; it does not sanitize developer
diagnostics or translate statuses into user-facing wording.

## Validate Uncertain Inputs

- Validate API responses, user input, browser APIs, and asynchronous failures at their boundaries.
- Treat permissions and authentication state as boundary inputs.
- Normalize legacy data at entry; follow [preference recovery](03-preferences.md#recover-invalid-values) for saved controls.
- Correct boundaries instead of adding placeholders, arbitrary string-to-union casts, or compatibility branches for impossible states inside typed owners.

## Write Async Workflows

- Prefer `async`/`await` with `try`/`catch` for sequential loading and mutations.
- Name callbacks by purpose, such as `loadPeriods`.
- Keep promise chaining when it expresses a shared promise or queue.
- Use `void` when a UI callback starts an internally handled async workflow without awaiting it.

## Reconcile Mutations

1. Use one complete backend record shape across reads and mutations; do not rebuild it from form values or create separate table/calendar records.
2. Forward cancellation signals through reads and disable form inputs/actions via submission status while saving.
3. For loaded cursor tables, use [the existing cache helpers](../../frontend/src/query/infiniteListCache.ts) to replace saved rows or remove confirmed deletions. When edits leave loaded rows out of order, retain their positions and show the shared out-of-order message with **Refresh**; confirmed deletion does not require backfilling the page.
4. Invalidate a table prefix when creation or changed filter membership requires a server read. Invalidate affected reference, dashboard, and related feature queries separately; do not invalidate solely to correct retained sort order.
5. Reconcile an existing calendar buffer or selected UI context with the authoritative saved row where needed; keep editable drafts independent of background refetches.

## Keep Application Selection with Its Domain

- Shared rendering components receive a selected key and emit selection events.
- Keep selection in the route or a domain hook when it must survive filters or pagination, span views, follow a resource, or reconcile after mutations and deletion.

## Limit Render Work

1. Trace renders during scrolling, pointer movement, filtering, selection, and mutations on frequently updated surfaces.
2. Preserve references for unaffected rows and cells.
3. Memoize only when stable inputs avoid meaningful work.
