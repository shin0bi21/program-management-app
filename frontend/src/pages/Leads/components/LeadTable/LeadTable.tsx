import Table from '../../../../common/components/Table/Table';
import type { LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadSortKey } from '../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';
import useLeadTable, { type UseLeadTableOptions } from './hooks/useLeadTable';
import useLeadTableData from './hooks/useLeadTableData';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type useLeadSelection from '../../hooks/selection/useLeadSelection';

interface LeadTableProps extends UseLeadTableOptions {
  queryKey: readonly unknown[];
  filters: LeadFilters;
  selection: Pick<ReturnType<typeof useLeadSelection>, 'selectedLeadId' | 'selectLead'>;
  preferences: ReturnType<typeof useTablePreferences<LeadSortKey>>;
  ready?: boolean;
}

/**
 * Displays paginated lead rows and their loading and retry states.
 * @param props - Applied filters, origin, row actions, table preferences, and row selection.
 * @example <LeadTable {...tableProps} filters={filters} />
 */
export default function LeadTable({
  queryKey, origin, canWrite, actions, filters, preferences, selection, ready = true,
}: LeadTableProps) {
  const columns = useLeadTable({ origin, canWrite, actions });
  const query = useLeadTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search.trim()
    || filters.statuses.length
    || filters.programIds.length
    || filters.submitterRoles.length,
  );

  return <Table
    label="Leads"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedLeadId}
    onRowSelect={selection.selectLead}
    state={preferences}
  />;
}
