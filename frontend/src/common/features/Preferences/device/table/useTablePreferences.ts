import { functionalUpdate, type ColumnSizingState, type OnChangeFn, type SortingState, type ColumnVisibilityState } from '@tanstack/react-table';
import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { isPreferenceObject, preferenceOption } from '../../preferences.utils';
import useDevicePreferences from '../useDevicePreferences';

export type TableSortState<SortKey extends string> = [{ id: SortKey; desc: boolean }];

interface UseTablePreferencesOptions<SortKey extends string> {
  key: PreferenceKey;
  /** The contract's server sort keys. */
  sortKeys: readonly SortKey[];
  defaultSorting: TableSortState<SortKey>;
}

/**
 * Owns browser-local table state for a page: sorting, column widths, and hidden columns, plus the
 * sort keys Table uses to mark sortable headers. Delegates localStorage persistence to useDevicePreferences.
 * @param options - Page preference key, contract sort keys, and default sort order.
 * @example useTablePreferences({ key: 'session-preferences', sortKeys: sessionSortKeySchema.options, defaultSorting: [{ id: 'date', desc: true }] })
 */
export default function useTablePreferences<SortKey extends string>({
  key,
  sortKeys,
  defaultSorting,
}: UseTablePreferencesOptions<SortKey>) {
  const normalizeSorting = tableSorting(sortKeys, defaultSorting);
  const { preferences, applyPreferences } = useDevicePreferences({
    scope: 'table',
    key,
    rules: {
      sorting: normalizeSorting,
      columnSizing: tableColumnEntries(isColumnWidth),
      // Typed as TanStack's ColumnVisibilityState so onColumnVisibilityChange can pass its maps back unchanged.
      columnVisibility: tableColumnEntries<boolean>(isHiddenColumn),
    },
  });

  return {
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
    }))) satisfies OnChangeFn<ColumnVisibilityState>,
  };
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
 * absent for one render (such as while the session loads) keeps its saved state instead of being cleaned away.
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
