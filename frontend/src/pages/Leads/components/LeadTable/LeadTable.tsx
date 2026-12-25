import Table from '../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../common/components/Table/Table.types';
import { leadSortKeySchema, type Lead, type LeadFilters, type LeadSortKey } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import useLeadTableData from './hooks/useLeadTableData';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type useLeadSelection from '../../hooks/selection/useLeadSelection';

interface LeadTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Lead>[];
  filters: LeadFilters;
  selection: Pick<ReturnType<typeof useLeadSelection>, 'selectedLeadId' | 'selectLead'>;
  preferences: ReturnType<typeof useTablePreferences<LeadSortKey>>;
  ready?: boolean;
}

/**
 * Displays paginated lead rows and their loading and retry states.
 * @param props - Applied filters, table preferences, and row selection.
 * @example <LeadTable {...tableProps} filters={filters} />
 */
export default function LeadTable({
  queryKey, columns, filters, preferences, selection, ready = true,
}: LeadTableProps) {
  const query = useLeadTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search.trim()
    || filters.statuses.length
    || filters.programIds.length
    || filters.submitterRoles.length,
  );

  return <Table
    enableColumnResizing
    label="Leads"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedLeadId}
    onRowSelect={selection.selectLead}
    sorting={preferences.sorting}
    sortableColumns={leadSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
