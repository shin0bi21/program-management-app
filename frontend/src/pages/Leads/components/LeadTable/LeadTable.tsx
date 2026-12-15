import type { ReactElement } from 'react';
import Table from '../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type { LeadSelection } from '../../hooks/selection/useLeadSelection';
import { LEAD_TABLE_KEYS, type Lead, type LeadFilters, type LeadSortKey } from '../../types';
import useLeadTableData from './hooks/useLeadTableData';

interface LeadTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Lead>[];
  filters: LeadFilters;
  selection: Pick<LeadSelection, 'selectedLeadId' | 'selectLead'>;
  preferences: Pick<TablePreferences<LeadSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
}

/**
 * Displays paginated lead rows and their loading and retry states.
 * @param props - Applied filters, table preferences, and row selection.
 * @example <LeadTable {...tableProps} filters={filters} />
 */
export default function LeadTable({
  queryKey, columns, filters, preferences, selection,
}: LeadTableProps): ReactElement {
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
