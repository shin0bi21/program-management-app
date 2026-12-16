import type { DateRange } from '../../../../../common/utils/dateRange';
import Table from '../../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { HOURS_TABLE_KEYS, type Hours, type HoursFilters, type HoursSortKey } from '../../types';
import useHoursTableData from './hooks/useHoursTableData';

interface HoursTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Hours>[];
  filters: HoursFilters;
  dateRange: DateRange;
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<HoursSortKey>;
    setSorting: (sorting: ListSort<HoursSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
  selection: {
    selectedRowId: Hours['id'] | null;
    selectRow: (item: Hours) => void;
  };
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, columns, filters, dateRange, preferences, selection,
}: HoursTableProps) {
  const query = useHoursTableData(queryKey, filters, dateRange, preferences.sorting);

  return <Table
    enableColumnResizing
    label="Hours"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    selectedKey={selection.selectedRowId}
    onRowSelect={selection.selectRow}
    sorting={preferences.sorting}
    sortableColumns={HOURS_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
