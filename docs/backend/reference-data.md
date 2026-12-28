# Shared Reference Data

Reference data is the small option lists that filters and selectors load. Shared
lookups each have one query under `backend/src/common/referenceData/services/`;
feature reference endpoints call those queries.

## Projections and Access

Paths are relative to `/api`.

| Endpoint | Projection | Access |
|---|---|---|
| `GET /reference-data/cycles` | `id`, `title`, `startsOn`, `endsOn`, `status` | Any consuming permission below |
| `GET /reference-data/programs` | `id`, `title` | Any consuming permission below, or `write:accounts` |
| `GET /reference-data/programs?includeInternal=true` | Youth and internal programs | `read:hours` or `read:tasks` |
| `GET /reference-data/programs?scope=assigned` | Assigned programs | Any signed-in user |
| `GET /reference-data/staff?feature=tasks` | Identity, display name, role, `writable` | `read:tasks`, with task scope |
| `GET /reference-data/staff?feature=hours` | Identity, display name, role, `writable` | `read:hours`, with hours scope |
| `GET /reference-data/schools` | `id`, `name` | `read:schools`, `write:schools`, or `read:youth_profiles` |
| `GET /reference-data/youth` | `id`, `firstName`, `lastName` | `read:youth_profiles` |

The consuming permissions are `read:programs`, `write:programs`, `read:sessions`,
`read:tasks`, `read:hours`, `read:youth_profiles`, `read:outreach`, and
`read:accounts`, checked with `requireAnyPermission(...)`. The staff `feature`
parameter selects both the read scope and the `writable` flag for that feature.

## Compose Feature-Owned Options

1. Declare each list as `<DOMAIN>_<FIELD>_OPTIONS` of `{ id, name }` in the
   feature's contract.
2. Serve the lists from `GET /<feature>/reference-data` with the feature's read
   permission, adding shared lookups when the page needs them.

| Endpoint | Returns |
|---|---|
| `GET /tasks/reference-data` | `categories`, `statuses`, `schedules` |
| `GET /hours/reference-data` | `categories` |
| `GET /sessions/reference-data` | Assigned `programs` with settings and `nextSessionDate`, `sessionTypes`, `statuses` |

## Label Reference Values

A reference value is stored, such as `task.status`, or derived in SQL, such as the
task schedule `CASE`. Either way its options list is the one source of its label:
the row query labels the value inside SQL and returns it beside the value as
`<field>Label`, so rows, search, and filters all show the same words. Serve the
options in the feature's reference data when a filter, selector, or empty group
needs labels without a row.

Print the outline for a new value with
`npm run --silent scaffold:backend -- reference <domain> <field>`.

The frontend renders `<field>Label` and the served option names, and keeps no map
from IDs to labels. Screen copy, such as section order and empty-state messages,
stays in the component. Filter by the same value the row shows, so a filter and its
label cannot disagree.
