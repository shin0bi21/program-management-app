import { apiClient, type RequestOptions } from '../../../../http/client';
import type { SchoolReference } from '../../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';
import type { YouthReference } from '../../../../../../backend/src/common/referenceData/youth/contracts/youthReferenceData.schemas';
import type { StaffReference, StaffReferenceFeature } from '../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference, ProgramReferenceQuery } from '../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';
import type { ProgramCategoryReference } from '../../../../../../backend/src/common/referenceData/programs/contracts/programCategoryReferenceData.schemas';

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
 * Loads active staff: everyone, or only those the user can see in one feature.
 * @param feature - Limits the list to visible staff and sets `writable`; omit to load everyone as not writable.
 * @param opts - Request cancellation options.
 * @example getStaffReferences('hours', { signal }) // [{ id, firstName: 'Avery', lastName: 'Lee', role: 'staff', writable: true }]
 */
export function getStaffReferences(feature?: StaffReferenceFeature, opts?: RequestOptions): Promise<StaffReference[]> {
  const query = feature ? `?${new URLSearchParams({ feature })}` : '';
  return apiClient.get<StaffReference[]>(`/reference-data/staff${query}`, opts);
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
