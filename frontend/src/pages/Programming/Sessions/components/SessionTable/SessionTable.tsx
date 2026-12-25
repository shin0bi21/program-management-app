import { useEffect } from 'react';
import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { type Session, type SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { sessionSortKeySchema, type SessionSortKey } from '../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import useSessionTableData from './hooks/useSessionTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

interface SessionTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Session>[];
  filters: SessionFilters;
  preferences: ReturnType<typeof useTablePreferences<SessionSortKey>>;
  selection: Pick<ReturnType<typeof useSessionSelection>, 'selectedSessionId' | 'selectSession' | 'syncSelectedSession'>;
  ready?: boolean;
}

/**
 * Displays paginated session records and reports view failures.
 * @example <SessionTable filters={filters} {...viewProps} />
 */
export default function SessionTable({
  queryKey,
  columns,
  filters,
  preferences,
  selection,
  ready = true,
}: SessionTableProps) {
  const { selectedSessionId, selectSession, syncSelectedSession } = selection;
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
    enableColumnResizing
    label="Sessions"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedSessionId}
    scrollToSelected={Boolean(selectedSessionId)}
    onRowSelect={selectSession}
    sorting={preferences.sorting}
    sortableColumns={sessionSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
