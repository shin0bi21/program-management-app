import type { ReactElement } from 'react';
import type { DateRange } from '../../../../../common/utils/dateRange';
import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { HoursSelection } from '../../hooks/selection/useHoursSelection';
import { HOURS_TABLE_KEYS, type Hours, type HoursFilters, type HoursSortKey } from '../../types';
import useHoursTableData from './hooks/useHoursTableData';

interface HoursTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Hours>[];
  filters: HoursFilters;
  dateRange: DateRange;
  preferences: Pick<TablePreferences<HoursSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<HoursSelection, 'selectedRowId' | 'selectRow'>;
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, columns, filters, dateRange, preferences, selection,
}: HoursTableProps): ReactElement {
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
