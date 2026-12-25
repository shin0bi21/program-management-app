import Table from '../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../common/components/Table/Table.types';
import { youthSortKeySchema, type YouthFilters, type YouthProfile, type YouthSortKey } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import useYouthTableData from './hooks/useYouthTableData';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';

interface YouthTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<YouthProfile>[];
  filters: YouthFilters;
  selectedProfileId: string | null;
  onRowSelect: (profile: YouthProfile) => void;
  preferences: ReturnType<typeof useTablePreferences<YouthSortKey>>;
  ready?: boolean;
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, selected ID, and selection callback.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selectedProfileId={selectedId} />
 */
export default function YouthTable({
  queryKey, columns, filters, preferences, selectedProfileId, onRowSelect, ready = true,
}: YouthTableProps) {
  const query = useYouthTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );

  return <Table
    enableColumnResizing
    label="Youth profiles"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedProfileId}
    onRowSelect={onRowSelect}
    sorting={preferences.sorting}
    sortableColumns={youthSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
