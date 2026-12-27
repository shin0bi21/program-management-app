import { useEffect } from 'react';
import Table from '../../../../../common/components/Table/Table';
import type { SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionSortKey } from '../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import useSessionTable, { type UseSessionTableOptions } from './hooks/useSessionTable';
import useSessionTableData from './hooks/useSessionTableData';
import type useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

interface SessionTableProps extends UseSessionTableOptions {
  queryKey: readonly unknown[];
  filters: SessionFilters;
  preferences: ReturnType<typeof useDevicePreferences<SessionSortKey>>['table'];
  selection: Pick<ReturnType<typeof useSessionSelection>, 'selectedSessionId' | 'selectSession' | 'syncSelectedSession'>;
  ready?: boolean;
}

/**
 * Displays paginated session records and reports view failures.
 * @example <SessionTable filters={filters} {...viewProps} />
 */
export default function SessionTable({
  queryKey,
  canWrite,
  actions,
  filters,
  preferences,
  selection,
  ready = true,
}: SessionTableProps) {
  const { selectedSessionId, selectSession, syncSelectedSession } = selection;
  const columns = useSessionTable({ canWrite, actions });
  const query = useSessionTableData(queryKey, filters, preferences.sorting, ready);
  const loadedSelection = query.rows.find(session => session.id === selectedSessionId);
  useEffect(() => {
    if (loadedSelection) syncSelectedSession(loadedSelection);
  }, [loadedSelection, syncSelectedSession]);

  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.programIds.length > 0
    || filters.sessionTypes.length > 0
    || filters.statuses.length > 0;

  return <Table
    label="Sessions"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedSessionId}
    scrollToSelected={Boolean(selectedSessionId)}
    onRowSelect={selectSession}
    state={preferences}
  />;
}
