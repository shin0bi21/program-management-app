import Table from '../../../../common/components/Table/Table';
import type { YouthFilters, YouthProfile, YouthSortKey } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import useYouthTable, { type UseYouthTableOptions } from './hooks/useYouthTable';
import useYouthTableData from './hooks/useYouthTableData';
import type useDevicePreferences from '../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';

interface YouthTableProps extends UseYouthTableOptions {
  queryKey: readonly unknown[];
  filters: YouthFilters;
  selectedProfileId: string | null;
  onRowSelect: (profile: YouthProfile) => void;
  preferences: ReturnType<typeof useDevicePreferences<YouthSortKey>>['table'];
  ready?: boolean;
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, row actions, selected ID, and selection callback.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selectedProfileId={selectedId} />
 */
export default function YouthTable({
  queryKey, canWrite, onEdit, onAddNote, filters, preferences, selectedProfileId, onRowSelect, ready = true,
}: YouthTableProps) {
  const columns = useYouthTable({ canWrite, onEdit, onAddNote });
  const query = useYouthTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );

  return <Table
    label="Youth profiles"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedProfileId}
    onRowSelect={onRowSelect}
    state={preferences}
  />;
}
