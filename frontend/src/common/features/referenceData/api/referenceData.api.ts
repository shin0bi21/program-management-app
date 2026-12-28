import { apiClient, type RequestOptions } from '../../../../http/client';
import type {
  CycleReference,
  ProgramCategoryReference,
  ProgramReference,
  ProgramReferenceQuery,
  SchoolReference,
  StaffReference,
  StaffReferenceFeature,
  YouthReference,
} from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

/**
 * Loads every cycle with its date bounds and state for filters and selectors.
 * @param opts - Request cancellation options.
 * @example getCycleReferences({ signal }) // [{ id, title: 'Fall 2026', startsOn, endsOn, status: 'active' }]
 */
export function getCycleReferences(opts?: RequestOptions): Promise<CycleReference[]> {
  return apiClient.get<CycleReference[]>('/reference-data/cycles', opts);
}

/**
 * Loads enabled categories for one program, or the full catalog when no program is specified.
 * @param programId - Selected program whose category settings apply.
 * @param opts - Request cancellation options.
 * @example getProgramCategoryReferences(programId, { signal }) // [{ id: 'session', name: 'Session' }, ...]
 */
export function getProgramCategoryReferences(programId?: string, opts?: RequestOptions): Promise<ProgramCategoryReference[]> {
  const path = '/reference-data/program-categories';
  const query = programId ? `?${new URLSearchParams({ programId })}` : '';
  return apiClient.get<ProgramCategoryReference[]>(path + query, opts);
}

/**
 * Loads program titles for filters and selectors.
 * @param query - Assignment scope and whether to include internal programs.
 * @param opts - Request cancellation options.
 * @example getProgramReferences({ scope: 'assigned' }, { signal }) // the user's assigned program titles
 */
export function getProgramReferences({ scope, includeInternal }: Partial<ProgramReferenceQuery> = {}, opts?: RequestOptions): Promise<ProgramReference[]> {
  const params = new URLSearchParams();
  if (scope) params.set('scope', scope);
  if (includeInternal) params.set('includeInternal', 'true');
  const path = params.size ? `/reference-data/programs?${params}` : '/reference-data/programs';
  return apiClient.get<ProgramReference[]>(path, opts);
}

/**
 * Loads active staff the user can see, marking those whose records the user can change in the feature.
 * @param feature - Tasks or Hours, which decides both read access and `writable`.
 * @param opts - Request cancellation options.
 * @example getStaffReferences('hours', { signal }) // [{ id, firstName: 'Avery', lastName: 'Lee', role: 'staff', writable: true }]
 */
export function getStaffReferences(feature: StaffReferenceFeature, opts?: RequestOptions): Promise<StaffReference[]> {
  return apiClient.get<StaffReference[]>(`/reference-data/staff?feature=${feature}`, opts);
}

/**
 * Loads every school name for filters and selectors.
 * @param opts - Request cancellation options.
 * @example getSchoolReferences({ signal }) // [{ id, name: 'Central High' }]
 */
export function getSchoolReferences(opts?: RequestOptions): Promise<SchoolReference[]> {
  return apiClient.get<SchoolReference[]>('/reference-data/schools', opts);
}

/**
 * Loads every youth's name for selectors such as open-session attendance.
 * @param opts - Request cancellation options.
 * @example getYouthReferences({ signal }) // [{ id, firstName: 'Avery', lastName: 'Lee' }]
 */
export function getYouthReferences(opts?: RequestOptions): Promise<YouthReference[]> {
  return apiClient.get<YouthReference[]>('/reference-data/youth', opts);
}
