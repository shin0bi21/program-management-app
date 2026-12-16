import { useEffect } from 'react';
import Table from '../../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session } from '../../../../../common/types/session';
import {
  SESSION_TABLE_KEYS,
  type SessionFilters,
  type SessionSortKey,
} from '../../types';
import useSessionTableData from './hooks/useSessionTableData';

interface SessionTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Session>[];
  filters: SessionFilters;
  dateRange: DateRange;
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<SessionSortKey>;
    setSorting: (sorting: ListSort<SessionSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
  selection: {
    selectedSessionId: Session['id'] | null;
    selectSession: (session: Session) => void;
    syncSelectedSession: (session: Session) => void;
  };
}

/**
 * Displays paginated session records and reports view failures.
 * @example <SessionTable filters={filters} dateRange={dateRange} {...viewProps} />
 */
export default function SessionTable({
  queryKey,
  columns,
  filters,
  dateRange,
  preferences,
  selection,
}: SessionTableProps) {
  const { selectedSessionId, selectSession, syncSelectedSession } = selection;
  const query = useSessionTableData(queryKey, filters, dateRange, preferences.sorting);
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
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedSessionId}
    scrollToSelected={Boolean(selectedSessionId)}
    onRowSelect={selectSession}
    sorting={preferences.sorting}
    sortableColumns={SESSION_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
