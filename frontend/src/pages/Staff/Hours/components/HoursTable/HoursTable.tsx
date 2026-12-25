import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { hoursSortKeySchema, type HoursSortKey } from '../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import useHoursTableData from './hooks/useHoursTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';

interface HoursTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Hours>[];
  filters: HoursFilters;
  preferences: ReturnType<typeof useTablePreferences<HoursSortKey>>;
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedRowId' | 'selectRow'>;
  ready?: boolean;
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, columns, filters, preferences, selection, ready = true,
}: HoursTableProps) {
  const query = useHoursTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0;

  return <Table
    enableColumnResizing
    label="Hours"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedRowId}
    onRowSelect={selection.selectRow}
    sorting={preferences.sorting}
    sortableColumns={hoursSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
