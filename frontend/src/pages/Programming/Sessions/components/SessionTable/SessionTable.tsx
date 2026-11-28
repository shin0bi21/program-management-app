import { useEffect, type ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import type { SessionSelection } from '../../hooks/selection/useSessionSelection';
import type { SessionControls } from '../../hooks/useSessionControls';
import {
  SESSION_TABLE_KEYS,
  type SessionListFilters,
  type SessionSortKey,
} from '../../types';
import { useSessionTableData } from './hooks/useSessionTableData';

interface SessionTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Session>[];
  filters: SessionListFilters;
  controls: Pick<SessionControls['table'], 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<SessionSelection, 'selectedSessionId' | 'selectSession' | 'syncSelectedSession'>;
  onMessageChange?: PageMessageChangeHandler;
}

/**
 * Displays paginated session records and reports view failures.
 * @example <SessionTable filters={filters} {...viewProps} />
 */
export default function SessionTable({
  queryKey,
  columns,
  filters,
  controls,
  selection,
  onMessageChange,
}: SessionTableProps): ReactElement {
  const { selectedSessionId, selectSession, syncSelectedSession } = selection;
  const query = useSessionTableData(queryKey, filters, controls.sorting, true);
  usePageMessageReporter(
    onMessageChange,
    query.error || query.nextPageError,
    { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry },
    tableRefreshMessage(query.refreshNotice),
  );
  const loadedSelection = query.rows.find(session => session.id === selectedSessionId);
  useEffect(() => {
    if (loadedSelection) syncSelectedSession(loadedSelection);
  }, [loadedSelection, syncSelectedSession]);

  const hasFilters = Boolean(filters.search)
    || Boolean(filters.cycleIds?.length)
    || Boolean(filters.programIds?.length)
    || Boolean(filters.sessionTypes?.length)
    || Boolean(filters.statuses?.length);

  return <Table
    enableColumnResizing
    ariaLabel="Sessions"
    columns={columns}
    hiddenColumnKeys={controls.hiddenColumns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Sessions unavailable', onRetry: query.retry } : undefined}
    emptyMessage={hasFilters ? 'No sessions match your search and filters' : 'No sessions yet'}
    keyExtractor={session => session.id}
    selectedKey={selectedSessionId || null}
    scrollToSelected={Boolean(selectedSessionId)}
    onRowSelect={selectSession}
    sorting={controls.sorting}
    sortableColumns={SESSION_TABLE_KEYS}
    onSortingChange={next => controls.setSorting(next as ListSort<SessionSortKey>)}
    columnWidths={controls.columnWidths}
    onColumnWidthsChange={controls.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
