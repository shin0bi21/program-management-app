import type { ListSort } from '../../../../components/Table/Table.types';
import type { PreferenceKey } from '../../account/api/preferences.api';
import { isPreferenceObject, preferenceIds } from '../../preferences';
import useDevicePreferences from '../useDevicePreferences';

/**
 * Normalizes a saved table sort order against the current supported column keys.
 * @example tableSorting(['name', 'status'], { key: 'name', direction: 'asc' })({ key: 'status', direction: 'desc' })
 */
function tableSorting<T extends string>(keys: readonly T[], fallback: ListSort<T>) {
  return (value: unknown): ListSort<T> => {
    if (!isPreferenceObject(value)) return fallback;
    const { key, direction } = value;
    if (typeof key !== 'string' || !keys.includes(key as T)) return fallback;
    if (direction !== 'asc' && direction !== 'desc') return fallback;
    return { key: key as T, direction };
  };
}

/**
 * Normalizes saved column widths, keeping only finite positive numbers for supported keys.
 * @example tableColumnWidths(['name', 'status'])({ name: 180, status: -1 }) // { name: 180 }
 */
function tableColumnWidths(keys: readonly string[]) {
  return (value: unknown): Record<string, number> => {
    if (!isPreferenceObject(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(
      (entry): entry is [string, number] => keys.includes(entry[0])
        && typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0,
    ));
  };
}

export interface TablePreferences<SortKey extends string> {
  sorting: ListSort<SortKey>;
  setSorting: (sorting: ListSort<SortKey>) => void;
  columnWidths: Record<string, number>;
  setColumnWidths: (widths: Record<string, number>) => void;
  hiddenColumns: string[];
  setHiddenColumns: (keys: string[]) => void;
}

/**
 * Restores browser-local sorting, column widths, and visibility for one user's table.
 * Unsupported column keys are ignored while valid settings remain usable.
 * @param options - Stable preference key, current supported column keys, and default sort order.
 * @example useTablePreferences({ key: 'session-filters', tableKeys: ['cycle', 'title'], defaultSorting: { key: 'cycle', direction: 'asc' } })
 */
export default function useTablePreferences<SortKey extends string>({ key, tableKeys, defaultSorting }: {
  key: PreferenceKey;
  tableKeys: readonly SortKey[];
  defaultSorting: ListSort<SortKey>;
}): TablePreferences<SortKey> {
  const { preferences, applyPreferences } = useDevicePreferences({
    namespace: 'table-preferences',
    key,
    fields: {
      sorting: tableSorting(tableKeys, defaultSorting),
      columnWidths: tableColumnWidths(tableKeys),
      hiddenColumns: preferenceIds(tableKeys),
    },
  });

  return {
    ...preferences,
    setSorting: (sorting: ListSort<SortKey>) => applyPreferences({ sorting }),
    setColumnWidths: (columnWidths: Record<string, number>) => applyPreferences({ columnWidths }),
    setHiddenColumns: (hiddenColumns: string[]) => applyPreferences({ hiddenColumns }),
  };
}
