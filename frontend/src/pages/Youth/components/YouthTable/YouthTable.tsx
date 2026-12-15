import type { ReactElement } from 'react';
import Table from '../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../common/features/Preferences/device/table/useTablePreferences';
import { YOUTH_TABLE_KEYS, type YouthFilters, type YouthProfile, type YouthSortKey } from '../../types';
import useYouthTableData from './hooks/useYouthTableData';

interface YouthTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<YouthProfile>[];
  filters: YouthFilters;
  selectedProfileId: string | null;
  onRowSelect: (profile: YouthProfile) => void;
  preferences: Pick<TablePreferences<YouthSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, selected ID, and selection callback.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selectedProfileId={selectedId} />
 */
export default function YouthTable({
  queryKey, columns, filters, preferences, selectedProfileId, onRowSelect,
}: YouthTableProps): ReactElement {
  const query = useYouthTableData(queryKey, filters, preferences.sorting);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );

  return <Table
    enableColumnResizing
    label="Youth profiles"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedProfileId}
    onRowSelect={onRowSelect}
    sorting={preferences.sorting}
    sortableColumns={YOUTH_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
