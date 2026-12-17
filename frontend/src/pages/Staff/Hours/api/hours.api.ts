import type { DateRange } from '../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { HoursCategory, SetHoursInput } from '../../../../../../backend/src/contracts/staff/hours/hours.schemas';
import type { Hours, HoursFilters } from '../types';

type DeleteHoursResult = { message: string };

export interface HoursReferenceData {
  categories: Array<{ id: HoursCategory; name: string }>;
  types: Array<{ id: Hours['type']; name: string }>;
}

export interface HoursQueryInput {
  filters: HoursFilters;
  dateRange: DateRange;
}

/**
 * Loads supported Hours categories and source types.
 * @param opts - Request cancellation options.
 * @example getHoursReferenceData({ signal })
 */
export function getHoursReferenceData(opts?: RequestOptions): Promise<HoursReferenceData> {
  return apiClient.get<HoursReferenceData>('/hours/reference-data', opts);
}

/**
 * Creates or updates an Hours entry and returns its complete saved record.
 * @param input - Complete creation fields or the fields to change on an existing entry.
 * @param id - Saved entry ID to update; omit it to create an entry.
 * @example setHours(input, itemId) // omit the ID to create
 */
export function setHours(input: SetHoursInput, id?: Hours['id']): Promise<Hours> {
  if (id) return apiClient.patch<Hours>(`/hours/${id}`, input);

  return apiClient.post<Hours>('/hours', input);
}

/**
 * Deletes an Hours entry.
 * @param id - Saved entry ID to delete.
 * @example deleteHours(itemId)
 */
export function deleteHours(id: Hours['id']): Promise<DeleteHoursResult> {
  return apiClient.delete<DeleteHoursResult>(`/hours/${id}`);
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
  if (filters.types.length) params.set('types', filters.types.join(','));
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.search) params.set('search', filters.search);
}
