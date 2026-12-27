import { functionalUpdate, type ColumnSizingState, type OnChangeFn, type SortingState, type VisibilityState } from '@tanstack/react-table';
import type { PreferenceKey } from '../../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { PageView } from '../../../../../components/PageContainer/PageContainer';
import usePreferences from '../../../usePreferences';
import { isPreferenceObject, preferenceOption } from '../../../preferences.utils';
import useDeviceStore from '../useDeviceStore/useDeviceStore';

export type TableSortState<SortKey extends string> = [{ id: SortKey; desc: boolean }];

const PAGE_VIEWS: readonly PageView[] = ['calendar', 'table'];

interface DevicePreferencesOptions<SortKey extends string> {
  key: PreferenceKey;
  /** The contract's server sort keys. */
  sortKeys: readonly SortKey[];
  defaultSorting: TableSortState<SortKey>;
  /** Starting view for pages that switch between calendar and table; table-only pages keep 'table'. */
  defaultView?: PageView;
}

/**
 * Normalizes a saved TanStack sorting state against the sort keys the server accepts.
 * @example tableSorting(['name', 'status'], [{ id: 'name', desc: false }])([{ id: 'status', desc: true }])
 */
function tableSorting<T extends string>(sortKeys: readonly T[], fallback: TableSortState<T>) {
  const readId = preferenceOption({ allowed: sortKeys }, null);

  return (value: unknown): TableSortState<T> => {
    const first: unknown = Array.isArray(value) ? value[0] : undefined;
    if (!isPreferenceObject(first)) return fallback;

    const id = readId(first.id);
    if (id === null || typeof first.desc !== 'boolean') return fallback;
    return [{ id, desc: first.desc }];
  };
}

/**
 * Builds a rule that keeps saved per-column entries whose values pass `keep`.
 * Entries are not checked against the current columns: TanStack ignores IDs it does not render, and a column
 * absent for one render (such as while permissions load) keeps its saved state instead of being cleaned away.
 * @example tableColumnEntries(isColumnWidth)({ name: 180, status: -1 }) // { name: 180 }
 */
function tableColumnEntries<V>(keep: (value: unknown) => value is V) {
  return (value: unknown): Record<string, V> => {
    if (!isPreferenceObject(value)) return {};

    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, V] => keep(entry[1])));
  };
}

/**
 * Accepts a usable saved column width: a finite positive number of CSS pixels.
 * @example isColumnWidth(180) // true
 */
function isColumnWidth(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Accepts a saved hidden-column entry; visible columns are stored by omission.
 * @example isHiddenColumn(false) // true
 */
function isHiddenColumn(value: unknown): value is false {
  return value === false;
}

/**
 * Owns one user's browser-local record for a page: its calendar/table view and its table's sorting, column
 * sizing, and visibility. The table group is Table's controlled state: TanStack's values with their on<Value>Change
 * handlers, which accept a value or an updater, plus the sort keys Table uses to mark sortable headers.
 * A saved sort the server no longer accepts falls back to the default.
 * @param options - Page preference key, the contract's sort keys, default sort order, and default view.
 * @example useDevicePreferences({ key: 'session-preferences', sortKeys: sessionSortKeySchema.options, defaultSorting: [{ id: 'date', desc: true }], defaultView: 'calendar' })
 */
export default function useDevicePreferences<SortKey extends string>({
  key,
  sortKeys,
  defaultSorting,
  defaultView = 'table',
}: DevicePreferencesOptions<SortKey>) {
  const normalizeSorting = tableSorting(sortKeys, defaultSorting);
  const { preferences, applyPreferences } = usePreferences({
    store: useDeviceStore(key),
    rules: {
      view: preferenceOption({ allowed: PAGE_VIEWS }, defaultView),
      sorting: normalizeSorting,
      columnSizing: tableColumnEntries(isColumnWidth),
      // Typed as TanStack's VisibilityState so onColumnVisibilityChange can pass its maps back unchanged.
      columnVisibility: tableColumnEntries<boolean>(isHiddenColumn),
    },
  });

  return {
    view: preferences.view,
    setView: (view: PageView) => applyPreferences({ view }),
    table: {
      sortKeys,
      sorting: preferences.sorting,
      onSortingChange: (updater => applyPreferences(current => ({
        sorting: normalizeSorting(functionalUpdate(updater, current.sorting)),
      }))) satisfies OnChangeFn<SortingState>,
      columnSizing: preferences.columnSizing,
      onColumnSizingChange: (updater => applyPreferences(current => ({
        columnSizing: functionalUpdate(updater, current.columnSizing),
      }))) satisfies OnChangeFn<ColumnSizingState>,
      columnVisibility: preferences.columnVisibility,
      onColumnVisibilityChange: (updater => applyPreferences(current => ({
        columnVisibility: functionalUpdate(updater, current.columnVisibility),
      }))) satisfies OnChangeFn<VisibilityState>,
    },
  };
}
