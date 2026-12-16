import Table from '../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../common/components/Table/Table.types';
import { LEAD_TABLE_KEYS, type Lead, type LeadFilters, type LeadSortKey } from '../../types';
import useLeadTableData from './hooks/useLeadTableData';

interface LeadTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Lead>[];
  filters: LeadFilters;
  selection: {
    selectedLeadId: Lead['id'] | null;
    selectLead: (lead: Lead) => void;
  };
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<LeadSortKey>;
    setSorting: (sorting: ListSort<LeadSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
}

/**
 * Displays paginated lead rows and their loading and retry states.
 * @param props - Applied filters, table preferences, and row selection.
 * @example <LeadTable {...tableProps} filters={filters} />
 */
export default function LeadTable({
  queryKey, columns, filters, preferences, selection,
}: LeadTableProps) {
  const query = useLeadTableData(queryKey, filters, preferences.sorting);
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
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedLeadId}
    onRowSelect={selection.selectLead}
    sorting={preferences.sorting}
    sortableColumns={LEAD_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
