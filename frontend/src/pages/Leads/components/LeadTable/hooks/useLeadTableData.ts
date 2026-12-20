import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';
import { getLeadTableData } from '../api/leadTable.api';
import type { Lead, LeadFilters, LeadSortKey } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { ListSort } from '../../../../../common/components/Table/Table.types';

/**
 * Loads paginated lead rows for the applied filters and sorting.
 * @param queryKey - List-only scope for this outreach collection.
 * @param filters - Applied search and filter selections.
 * @param sorting - Server-compatible table order.
 * @example useLeadTableData(['leads', 'table', 'external'], filters, sorting)
 */
export default function useLeadTableData(
  queryKey: readonly unknown[],
  filters: LeadFilters,
  sorting: ListSort<LeadSortKey>,
) {
  return useInfiniteListQuery<Lead>({
    ordering: { direction: sorting.direction, getValue: lead => getLeadSortValue(lead, sorting.key) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getLeadTableData(
      filters,
      { signal },
      { ...sorting, cursor: pageParam },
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
