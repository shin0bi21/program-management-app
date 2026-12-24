import type { DateRange } from '../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Hours, HoursFilters, HoursReferenceData, SetHoursInput, SetHoursPlacementInput } from '../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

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
 * Creates or replaces an Hours entry and returns its complete saved record.
 * @param input - Complete editable entry fields.
 * @param id - Saved entry ID to replace; omit it to create an entry.
 * @example setHours(input, itemId) // omit the ID to create
 */
export function setHours(input: SetHoursInput, id?: Hours['id']): Promise<Hours> {
  if (id) return apiClient.put<Hours>(`/hours/${id}`, input);

  return apiClient.post<Hours>('/hours', input);
}

/**
 * Moves an Hours entry to a new date and returns its complete saved record.
 * @param id - Saved entry ID to move.
 * @param input - Destination business date.
 * @example setHoursPlacement(itemId, { date: '2026-08-20' })
 */
export function setHoursPlacement(id: Hours['id'], input: SetHoursPlacementInput): Promise<Hours> {
  return apiClient.patch<Hours>(`/hours/${id}/placement`, input);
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
