import tableRefreshMessage from '../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { TableColumnDef } from '../../../../common/components/Table/Table.types';
import type { ListSort } from '../../../../common/components/Table/Table.types';
import type { LeadPreferences } from '../../hooks/preferences/useLeadPreferences';
import { LEAD_TABLE_KEYS, type Lead, type LeadFilters, type LeadSortKey } from '../../types';
import { useLeadTableData } from './hooks/useLeadTableData';

interface LeadTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Lead>[];
  filters: LeadFilters | null;
  selectedLeadId: string | null;
  onLeadSelect: (lead: Lead) => void;
  preferences: Pick<LeadPreferences['table'], 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  onMessageChange?: PageMessageChangeHandler;
}

/**
 * Displays paginated lead rows and their loading and retry states.
 * @param props - Applied filters, table preferences, selection, and page callbacks.
 * @example <LeadTable {...tableProps} filters={{ statuses: ['new'] }} />
 */
export default function LeadTable({
  queryKey, columns, filters, preferences, selectedLeadId, onLeadSelect, onMessageChange,
}: LeadTableProps) {
  const query = useLeadTableData(queryKey, filters, preferences.sorting);
  usePageMessageReporter(onMessageChange, query.error || query.nextPageError, { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry }, tableRefreshMessage(query.refreshNotice));
  const hasFilters = Boolean(filters && (
    filters.search?.trim()
    || filters.statuses?.length
    || filters.programIds?.length
    || filters.origins?.length
    || filters.submitterRoles?.length
  ));

  return <Table
    enableColumnResizing
    ariaLabel="Leads"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={query.leads}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.leads.length ? { title: 'Leads unavailable', onRetry: query.retry } : undefined}
    emptyMessage={hasFilters ? 'No leads match these filters' : 'No leads yet'}
    keyExtractor={lead => lead.id}
    selectedKey={selectedLeadId ?? undefined}
    onRowSelect={onLeadSelect}
    sorting={preferences.sorting}
    sortableColumns={LEAD_TABLE_KEYS}
    onSortingChange={next => preferences.setSorting(next as ListSort<LeadSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
