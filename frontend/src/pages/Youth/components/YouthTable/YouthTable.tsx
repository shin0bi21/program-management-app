import Table from '../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../common/components/Table/Table.types';
import { YOUTH_TABLE_KEYS, type YouthFilters, type YouthProfile, type YouthSortKey } from '../../types';
import useYouthTableData from './hooks/useYouthTableData';

interface YouthTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<YouthProfile>[];
  filters: YouthFilters;
  selectedProfileId: string | null;
  onRowSelect: (profile: YouthProfile) => void;
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<YouthSortKey>;
    setSorting: (sorting: ListSort<YouthSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, selected ID, and selection callback.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selectedProfileId={selectedId} />
 */
export default function YouthTable({
  queryKey, columns, filters, preferences, selectedProfileId, onRowSelect,
}: YouthTableProps) {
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
