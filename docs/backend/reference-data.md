# Shared Reference Data

Reference data supplies the small projections used by filters and selectors across
route families. Each shared lookup has one query under
`backend/src/features/referenceData/services/` and one HTTP adapter. Feature
services compose those lookups when necessary; they do not copy their SQL into each
feature's reference endpoint. Frontend caching and reconciliation follow
[Share Reference Lookups](../frontend/02-state-and-data.md#share-reference-lookups).

## Projections and Access

All paths below are relative to `/api`. Authentication, rate limiting, request
validation where applicable, and the global error handler still apply.

| Endpoint | Projection | Access |
|---|---|---|
| `GET /reference-data/cycles` | `id`, `title`, `startsOn`, `endsOn`, `status` | Any consuming capability listed below |
| `GET /reference-data/programs` | `id`, `title` | Any consuming capability below, or `write:accounts` |
| `GET /reference-data/programs?includeInternal=true` | Youth and internal program IDs and titles | `read:hours` or `read:tasks` |
| `GET /reference-data/programs?assignedOnly=true` | Assigned program IDs and titles | Any authenticated user; the program-access policy determines assignments |
| `GET /reference-data/staff?feature=tasks` | Identity, display name, role, `writable` | `read:tasks`, with task read/write scope |
| `GET /reference-data/staff?feature=hours` | Identity, display name, role, `writable` | `read:hours`, with hours read/write scope |
| `GET /reference-data/schools` | `id`, `name` | Any of `read:schools`, `write:schools`, `read:youth_profiles` |
| `GET /reference-data/youth` | `id`, `firstName`, `lastName` | `read:youth_profiles` |

Cycle and unrestricted program consumers are `read:programs`, `write:programs`,
`read:sessions`, `read:tasks`, `read:hours`, `read:youth_profiles`, `read:outreach`,
and `read:accounts`. The program-only cases support account assignment and the
authenticated My Account page. These are alternative permissions, checked with
`requireAnyPermission(...)`, for minimal metadata only, not permission to read or
manage the complete domain records. Management endpoints keep their own permissions
and record policies.

Staff results include only active staff, project managers, and administrators
visible under the shared staff read policy. Use `staff` and the canonical
`StaffReference` projection throughout these workflows; identities stay in `users`,
and `staffId` refers to a user ID. The required `feature` determines both read
authorization and the domain-specific `writable` flag: a Tasks capability must not
authorize an Hours lookup or make a staff member writable in Hours.

## Compose Feature-Owned Options

Keep domain choices beside their feature, declared explicitly as `{ id, name }` so
display wording stays visible at the feature owner. Avoid a global registry for
unrelated statuses or categories. Page hooks compose these results with the shared
cycle, program, and staff lookups.

1. Declare the feature's option lists as `<DOMAIN>_<FIELD>_OPTIONS` constants in
   `services/<domain>ReferenceData.ts`. The file holds only options and label
   lookups, with no queries.
2. Return them from `get<Domain>ReferenceData()` in `services/<domain>Service.ts`,
   which also composes any scoped lookups the endpoint needs, such as programs.
3. Serve the result from `GET /<feature>/reference-data` with the feature's read
   permission.

| Endpoint | Returns |
|---|---|
| `GET /tasks/reference-data` | `categories` and `statuses` |
| `GET /hours/reference-data` | `categories` and `types` |
| `GET /sessions/reference-data` | `programs` assigned to the user, with their settings, and `sessionTypes` |

- Hours and Tasks share category choices, including `session`. An Hours entry's
  type identifies its source: new entries are `regular`, with any category, or
  `session`, linked to a program session with the Session category. Historical
  task-linked hours appear as regular entries and protect the referenced task from
  deletion while the link exists.
- Task statuses are Open and Closed. An open task's start and due dates determine
  its calendar color, dashboard schedule group, and overdue cue; closing a task
  clears them.
- A youth program may omit all schedule defaults; a session for that program needs
  an explicit date and times. Internal programs carry no youth or schedule settings
  and are available through the staff-work program lookup.
