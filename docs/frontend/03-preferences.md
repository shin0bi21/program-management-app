# Preferences

Own saved preferences in a page preference hook. Keep its fields,
defaults, allowed values, role rules, and option sources together.

| Value | Owner | Lifetime |
|---|---|---|
| Account search and filters | `useAccountPreferences` through a page hook | Across navigation and devices |
| Page view (`calendar`/`table`) and table sorting, widths, visibility | `useViewPreference` and `useTablePreferences` (built on `useDevicePreferences`) | Browser-local, isolated by user and page |

## Account Preferences

### Shape Saved Page Preferences

- Save submitted `search` and category `filters` (`Record<string, string[]>`)
  at the top level (`{ search, filters }`).
- The preferences API enforces this `{ search, filters }` shape across every
  preference key.
- Shape `filters` from the page's `FilterCard` categories. Persist selected
  cycle IDs and derive date ranges from the current cycles at read time.
- Expose category selections to `FilterCard` and applied search to `SearchInput`
  through `preferences.search`. Clear all empties the category selections and
  preserves search; clearing search preserves the category selections.
- **Contract names:** `Saved<Domain>Preferences` is the persisted DB JSON shape
  (`Partial<Saved<Domain>Preferences>` for incomplete test fixtures). The live
  preferences are the inferred return of `use<Domain>Preferences`.

### Declare Fields

1. Declare `filters` with named exports from `common/features/Preferences/preferences.ts`.
2. Use the rule names directly; each supplies a default and repairs invalid values.

| Rule | Use |
|---|---|
| `preferenceOption(allowed, fallback)` | One finite option |
| `preferenceOptions(allowed, fallback?, available?)` | Multiple finite options |
| `preferenceIds(available, fallback?)` | Multiple record IDs |
| `preferenceText(fallback?)` | Trimmed text |

- Pass `filters` to `useAccountPreferences`; it owns top-level `search`
  normalization and merges partial `filters` updates automatically.
- Read `preferences` and submit partial changes with `applyPreferences`.
- Do not mirror persisted fields in local state or add restoration, save-merging, or option-recovery effects.

See the [Hours preference hook](../../frontend/src/pages/Staff/Hours/hooks/preferences/useHoursPreferences.ts) for a complete caller.

### Recover Invalid Values

1. Pass `waiting` while initial option dependencies load or the role needed for field rules is unresolved.
2. After option loading fails, treat options as unavailable; do not wait indefinitely or substitute an authoritative empty list.
3. Supply option availability according to the rule type:

   | Rule type | Loading or failed | Successful load |
   |---|---|---|
   | Record IDs | `undefined`; preserve selections | Available IDs; an empty list clears stale selections |
   | Finite options | `null` | Allowed options |

4. Replace missing or malformed fields with their fallback.
5. Preserve valid empty arrays, explicit nullable selections, and valid sibling fields.
6. Do not reset preferences because of unrelated application errors.

### Gate Initial Requests

1. Restore and normalize preferences before collection requests start.
2. Pass the hook result as `preferences` to `PageContainer`. `PageContainer` is
   pure layout: header controls, dashboards, tables, and calendars mount
   immediately. `SearchInput` and `FilterCard` menus wait on `preferences.ready`.
3. Pass `ready` (default `true`) into table, calendar, and dashboard widgets so
   each widget gates its own requests (`enabled` in `useInfiniteListQuery` and
   `useDataBuffer`) and its shared primitive (`Table`, `TimelineCalendar`,
   `Dashboard`) renders one consistent loading state.
4. Settle readiness after restoration, including failed loads that supply defaults.
5. Keep preference and option errors visible without blocking the whole toolbar;
   `FilterCard` shows a loading spinner until `preferences.ready`.

### Derive Timeline Bounds from Cycles

1. Persist `cycleIds` with the normal multi-select rules.
2. Wait for initial cycle loading before restoration; preserve selections if loading fails.
3. Derive bounds with [getCycleDateRange](../../frontend/src/common/utils/cycleDateRange.ts); do not persist a second range.
4. Mount cycle-bounded views only when cycle loading succeeds and `dateRange` exists.

Dashboards own their reporting scope independently of collection filters.

## Device Preferences

1. Use `useDevicePreferences({ namespace, key, fields })` for browser-local preferences scoped by signed-in user.
2. Call `useTablePreferences({ key, tableKeys, defaultSorting })` directly in the page for table sorting, column widths, and visibility, and pass `tablePreferences` directly to `<PageContainer>` and `<*Table>`.
3. Call `useViewPreference(key, defaultView)` for pages that switch between calendar and table views.
4. Keep device/display fields out of the preference API; do not add page-owned storage effects.

- Device preferences survive reloads and logout; clearing site data resets them.
- Storage failures leave edits usable in memory.

### Rename a Persisted Column

1. Use the canonical column key in `tableKeys` and `defaultSorting`. Browser-local table preferences ignore retired keys and fall back to default sorting, width, and visibility for the renamed column.
2. Preserve sorting, widths, and visibility saved under current keys; do not reset the whole table preference record.

## Expose Page Preferences

Return these groups from `hooks/preferences/use<Domain>Preferences`.

| Group | Members |
|---|---|
| `search` | `appliedValue`, `apply(search)` |
| `filters` | `values`, `definitions`, `apply(patch)` |

- Keep `ready`, `error`, and optional `view`/`setView` at the top level.
- Pass the hook result as `preferences` to [PageContainer](../../frontend/src/common/components/PageContainer/PageContainer.tsx).
- Pass `tablePreferences` from `useTablePreferences` directly to `PageContainer` and `<*Table>`; each table types it as `ReturnType<typeof useTablePreferences<SortKey>>`.
- Expose one typed `appliedFilters` object from the same hook, using the domain's request filter contract. Include saved `search` when the page has search, together with normalized filter fields and necessary derived inputs.
- Pass `appliedFilters` directly to each table/calendar; routes do not rebuild it or append search. Keep sorting, cursors, and visible request ranges with their view owners.
- Persist submitted search through `useAccountPreferences` (normalized automatically).
  Keep the draft inside `SearchInput`.
- Keep `appliedFilters` available as a normalized projection; `ready` gates its consumers through `PageContainer`. Gate any consumer outside that container separately.
- Keep `appliedFilters` derived rather than separately stored or cached. Preserve domain field names and preference keys; do not add fields for controls a page does not have.
- Filter category `values` remain array-valued selections for `FilterCard`. Search is part of `appliedFilters`, not that category map. Clearing filter categories preserves search; clearing search preserves category selections.
- Derive `dateRange` from saved cycles in the hook and retain stable identity
  for calendar period building. Hours, Tasks, and Sessions expose the range separately
  from `appliedFilters` so views can use it to bound requests or calendar display.

### Apply Search

1. Keep the draft inside `SearchInput`; page hooks expose only the applied search and its apply callback.
2. Save the submitted text on Search or Enter; `SearchInput` trims it before invoking the callback. Do not debounce or defer it.
3. On Clear, `SearchInput` applies an empty string through the same submit handler, using `onApply` or falling back to `onChange` for live filtering.

### Define Filters

1. Supply filter `values`, `definitions`, and an `apply` callback in the page
   preferences (`filters => applyPreferences({ filters })`).
2. Reuse shared reference-data category builders from [referenceData/filters.ts](../../frontend/src/common/features/referenceData/filters.ts) (`programFilter`, `cycleFilter`, `staffFilter`, `schoolFilter`) when filtering by those domains.
3. Match definition IDs to persisted fields and `values` keys. `PageContainer`
   sends a patch for the selected category on Apply or Clear, and one patch for
   every field in `values` on Clear all.
4. Use `Ids` for record-ID arrays and plural enum names. Use `Id` or singular enum names for single selections. Preserve existing persisted names.

Supply only applied choices in `values`. The open category owns its checkbox draft until Back or popup dismissal.

Follow [FilterCard](../../frontend/src/common/components/FilterCard/FilterCard.tsx) and its [category owner](../../frontend/src/common/components/FilterCard/components/FilterCategoryCard.tsx) for filter drafts and dismissal.
