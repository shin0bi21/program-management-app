import type { ColumnSizingState, SortingState, VisibilityState } from '@tanstack/react-table';
import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { isPreferenceObject } from '../../preferences';
import useDevicePreferences from '../useDevicePreferences';

export type TableSortState<SortKey extends string> = [{ id: SortKey; desc: boolean }];

/**
 * Normalizes a saved TanStack sorting state against the current supported column keys.
 * @example tableSorting(['name', 'status'], [{ id: 'name', desc: false }])([{ id: 'status', desc: true }])
 */
function tableSorting<T extends string>(keys: readonly T[], fallback: TableSortState<T>) {
  return (value: unknown): TableSortState<T> => {
    if (!Array.isArray(value) || value.length === 0 || !isPreferenceObject(value[0])) return fallback;
    const { id, desc } = value[0];
    if (typeof id !== 'string' || !keys.includes(id as T) || typeof desc !== 'boolean') return fallback;
    return [{ id: id as T, desc }];
  };
}

/**
 * Normalizes saved TanStack column widths, keeping only finite positive numbers for supported keys.
 * @example tableColumnSizing(['name', 'status'])({ name: 180, status: -1 }) // { name: 180 }
 */
function tableColumnSizing(keys: readonly string[]) {
  return (value: unknown): ColumnSizingState => {
    if (!isPreferenceObject(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(
      (entry): entry is [string, number] => keys.includes(entry[0])
        && typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0,
    ));
  };
}

/**
 * Normalizes saved TanStack column visibility, keeping only hidden (false) entries for supported keys.
 * @example tableColumnVisibility(['name', 'status'])({ status: false, removed: false }) // { status: false }
 */
function tableColumnVisibility(keys: readonly string[]) {
  return (value: unknown): VisibilityState => {
    if (!isPreferenceObject(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(
      (entry): entry is [string, boolean] => keys.includes(entry[0]) && entry[1] === false,
    ));
  };
}

/**
 * Restores browser-local TanStack sorting, column sizing, and visibility for one user's table.
 * Unsupported column keys are ignored while valid settings remain usable.
 * @param options - Stable preference key, current supported column keys, and default sort order.
 * @example useTablePreferences({ key: 'session-filters', tableKeys: ['cycle', 'title'], defaultSorting: [{ id: 'cycle', desc: false }] })
 */
export default function useTablePreferences<SortKey extends string>({
  key,
  tableKeys,
  columnKeys = tableKeys,
  defaultSorting,
}: {
  key: PreferenceKey;
  tableKeys: readonly SortKey[];
  columnKeys?: readonly string[];
  defaultSorting: TableSortState<SortKey>;
}) {
  const normalizeSorting = tableSorting(tableKeys, defaultSorting);
  const { preferences, applyPreferences } = useDevicePreferences({
    namespace: 'table-preferences',
    key,
    fields: {
      sorting: normalizeSorting,
      columnSizing: tableColumnSizing(columnKeys),
      columnVisibility: tableColumnVisibility(columnKeys),
    },
  });

  return {
    ...preferences,
    setSorting: (sorting: SortingState) => applyPreferences({ sorting: normalizeSorting(sorting) }),
    setColumnSizing: (columnSizing: ColumnSizingState) => applyPreferences({ columnSizing }),
    setColumnVisibility: (columnVisibility: VisibilityState) => applyPreferences({ columnVisibility }),
  };
}
