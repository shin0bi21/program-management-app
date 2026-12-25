import type { DateRange } from '../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Hours, HoursFilters, HoursReferenceData, SetHoursInput } from '../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

export interface HoursQueryInput {
  filters: HoursFilters;
  dateRange: DateRange;
}

/**
 * Loads supported Hours categories.
 * @param opts - Request cancellation options.
 * @example getHoursReferenceData({ signal })
 */
export function getHoursReferenceData(opts?: RequestOptions): Promise<HoursReferenceData> {
  return apiClient.get<HoursReferenceData>('/hours/reference-data', opts);
}

/**
 * Creates or updates an Hours entry (keeping omitted fields on edit) and returns its complete saved record.
 * @param input - Complete entry fields on create, or the fields to change on an existing entry.
 * @param id - Saved entry ID to update; omit it to create an entry.
 * @example setHours({ date: '2026-08-20' }, itemId) // omit the ID to create with full input
 */
export function setHours(input: SetHoursInput, id?: Hours['id']): Promise<Hours>;
export function setHours(input: Partial<SetHoursInput>, id: Hours['id']): Promise<Hours>;
export function setHours(input: SetHoursInput | Partial<SetHoursInput>, id?: Hours['id']): Promise<Hours> {
  if (id) return apiClient.patch<Hours>(`/hours/${id}`, input);

  return apiClient.post<Hours>('/hours', input);
}

/**
 * Deletes an Hours entry.
 * @param id - Saved entry ID to delete.
 * @example deleteHours(itemId)
 */
export function deleteHours(id: Hours['id']): Promise<void> {
  return apiClient.delete<void>(`/hours/${id}`);
}

/**
 * Adds selected Hours filters to the request parameters.
 * @param params - Request parameters to update in place.
 * @param filters - Applied restrictions; empty selections leave that field unrestricted.
 * @example applyHoursFilters(params, filters) // empty selections add no restriction
 */
export function applyHoursFilters(params: URLSearchParams, filters: HoursFilters) {
  if (filters.staffIds.length) params.set('staffIds', filters.staffIds.join(','));
  if (filters.categories.length) params.set('categories', filters.categories.join(','));
  if (filters.programIds.length) params.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.search) params.set('search', filters.search);
}
