import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';
import { getLeadTableData } from '../api/leadTable.api';
import type { Lead, LeadFilters } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadSortKey } from '../../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';
import type { TableSortState } from '../../../../../common/features/Preferences/device/table/useTablePreferences';

/**
 * Loads paginated lead rows for the applied filters and sorting.
 * @param queryKey - Leads table query prefix shared with the page's save reconciliation.
 * @param filters - Applied search and filter selections.
 * @param sorting - Selected TanStack sorting state.
 * @example useLeadTableData(['leads', 'table'], filters, sorting)
 */
export default function useLeadTableData(
  queryKey: readonly unknown[],
  filters: LeadFilters,
  sorting: TableSortState<LeadSortKey>,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Lead>({
    enabled,
    ordering: { direction, getValue: lead => getLeadSortValue(lead, sort) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getLeadTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load leads',
  });
}

/**
 * Supplies the server-compatible value for a lead's selected order.
 * @param lead - Complete saved lead.
 * @param key - Active table sort column.
 * @example getLeadSortValue(lead, 'firstName') // lower-case youth first name
 */
function getLeadSortValue(lead: Lead, key: LeadSortKey) {
  return {
    firstName: lead.youthFirstName.toLowerCase(),
    lastName: lead.youthLastName.toLowerCase(),
    school: lead.school.toLowerCase(),
    program: lead.recommendedProgram?.toLowerCase() ?? null,
    status: lead.status,
    created: lead.createdAt,
  }[key];
}
