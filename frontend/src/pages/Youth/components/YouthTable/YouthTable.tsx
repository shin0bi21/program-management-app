import Table from '../../../../common/components/Table/Table';
import type { YouthFilters } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthSortKey } from '../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';
import useYouthTable, { type UseYouthTableOptions } from './hooks/useYouthTable';
import useYouthTableData from './hooks/useYouthTableData';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type { useYouthSelection } from '../../hooks/selection/useYouthSelection';

interface YouthTableProps extends UseYouthTableOptions {
  queryKey: readonly unknown[];
  filters: YouthFilters;
  selection: Pick<ReturnType<typeof useYouthSelection>, 'selectedProfileId' | 'selectProfile'>;
  preferences: ReturnType<typeof useTablePreferences<YouthSortKey>>;
  ready?: boolean;
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, row actions, and row selection.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selection={selection} />
 */
export default function YouthTable({
  queryKey, canWrite, actions, filters, preferences, selection, ready = true,
}: YouthTableProps) {
  const columns = useYouthTable({ canWrite, actions });
  const query = useYouthTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );

  return <Table
    label="Youth profiles"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedProfileId}
    onRowSelect={selection.selectProfile}
    state={preferences}
  />;
}
