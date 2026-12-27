import Table from '../../../../../common/components/Table/Table';
import type { HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursSortKey } from '../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import useHoursTable, { type UseHoursTableOptions } from './hooks/useHoursTable';
import useHoursTableData from './hooks/useHoursTableData';
import type useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';

interface HoursTableProps extends UseHoursTableOptions {
  queryKey: readonly unknown[];
  filters: HoursFilters;
  preferences: ReturnType<typeof useDevicePreferences<HoursSortKey>>['table'];
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedRowId' | 'selectRow'>;
  ready?: boolean;
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, canWrite, staff, actions, filters, preferences, selection, ready = true,
}: HoursTableProps) {
  const columns = useHoursTable({ canWrite, staff, actions });
  const query = useHoursTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0;

  return <Table
    label="Hours"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedRowId}
    onRowSelect={selection.selectRow}
    state={preferences}
  />;
}
