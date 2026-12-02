import { useEffect, type ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import type { TablePreferences } from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { SessionSelection } from '../../hooks/selection/useSessionSelection';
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
  preferences: Pick<TablePreferences<SessionSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<SessionSelection, 'selectedSessionId' | 'selectSession' | 'syncSelectedSession'>;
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
}: SessionTableProps): ReactElement {
  const { selectedSessionId, selectSession, syncSelectedSession } = selection;
  const query = useSessionTableData(queryKey, filters, dateRange, preferences.sorting);
  usePageMessageReporter(
    undefined,
    query.error || query.nextPageError,
    { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry },
    tableRefreshMessage(query.refreshNotice),
  );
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
    ariaLabel="Sessions"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Sessions unavailable', onRetry: query.retry } : undefined}
    emptyMessage={hasFilters ? 'No sessions match your search and filters' : 'No sessions yet'}
    keyExtractor={session => session.id}
    selectedKey={selectedSessionId}
    scrollToSelected={Boolean(selectedSessionId)}
    onRowSelect={selectSession}
    sorting={preferences.sorting}
    sortableColumns={SESSION_TABLE_KEYS}
    onSortingChange={next => preferences.setSorting(next as ListSort<SessionSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
