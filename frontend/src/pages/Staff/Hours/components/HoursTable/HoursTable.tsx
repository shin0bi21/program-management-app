import type { DateRange } from '../../../../../common/utils/dateRange';
import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { hoursSortKeySchema, type Hours, type HoursFilters, type HoursSortKey } from '../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import useHoursTableData from './hooks/useHoursTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';

interface HoursTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Hours>[];
  filters: HoursFilters;
  dateRange: DateRange;
  preferences: ReturnType<typeof useTablePreferences<HoursSortKey>>;
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedRowId' | 'selectRow'>;
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, columns, filters, dateRange, preferences, selection,
}: HoursTableProps) {
  const query = useHoursTableData(queryKey, filters, dateRange, preferences.sorting);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || filters.types.length > 0;

  return <Table
    enableColumnResizing
    label="Hours"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedRowId}
    onRowSelect={selection.selectRow}
    sorting={preferences.sorting}
    sortableColumns={hoursSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
