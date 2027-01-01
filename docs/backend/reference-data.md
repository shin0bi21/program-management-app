# Shared Reference Data

Reference data is the small option lists that filters and selectors load. Shared
lookups live in `backend/src/common/referenceData/`, where each resource has a
folder with its route, contract, and query. Feature reference endpoints call those queries.

## Projections and Access

Paths are relative to `/api`.

| Endpoint | Projection | Access |
|---|---|---|
| `GET /reference-data/cycles` | `id`, `title`, `startsOn`, `endsOn`, `status` | Any signed-in user |
| `GET /reference-data/programs` | `id`, `title` | Staff |
| `GET /reference-data/programs?includeInternal=true` | Youth and internal programs | Staff |
| `GET /reference-data/programs?scope=assigned` | Assigned programs | Any signed-in user |
| `GET /reference-data/program-categories` | `id`, `name` | Staff |
| `GET /reference-data/program-categories?programId=` | Categories enabled for the program | Staff; empty without access to the program |
| `GET /reference-data/staff` | Identity, display name, role, `writable` (always false) | Staff, for all active staff |
| `GET /reference-data/staff?feature=tasks` | Identity, display name, role, `writable` | Staff, for visible staff |
| `GET /reference-data/staff?feature=hours` | Identity, display name, role, `writable` | Staff, for visible staff |
| `GET /reference-data/schools` | `id`, `name` | Staff |
| `GET /reference-data/youth` | `id`, `firstName`, `lastName` | Staff |

The staff `feature` parameter limits the list to staff whose records the user can
see, and sets `writable` on the ones they can save records for. Leave it out
when a page needs every active staff member.

## Compose Feature-Owned Options

1. Declare each list as `<DOMAIN>_<FIELD>_OPTIONS` of `{ id, name }` in the
   feature's contract.
2. Serve the lists from `GET /<feature>/reference-data` with the feature's
   access, adding shared lookups when the page needs them.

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
