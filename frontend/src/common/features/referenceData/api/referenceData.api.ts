import { apiClient, type RequestOptions } from '../../../../http/client';

export interface NamedReference {
  id: string;
  name: string;
}

export interface ProgramReference {
  id: string;
  title: string;
}

export interface ProgramReferenceOptions {
  assignedOnly?: boolean;
  includeInternal?: boolean;
}
export type SchoolReference = NamedReference;

export interface CycleReference {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  state: 'upcoming' | 'active' | 'completed';
}

export type StaffReferenceFeature = 'tasks' | 'hours';

export interface StaffReference extends NamedReference {
  firstName: string;
  lastName: string;
  role: string;
  writable: boolean;
}

export interface YouthReference {
  id: string;
  firstName: string;
  lastName: string;
}

/**
 * Loads every cycle with its date bounds and state for filters and selectors.
 * @param opts - Request cancellation options.
 * @example getCycleReferences({ signal }) // [{ id, title: 'Fall 2026', startsOn, endsOn, state: 'active' }]
 */
export function getCycleReferences(opts?: RequestOptions) {
  return apiClient.get<CycleReference[]>('/reference-data/cycles', opts);
}

/**
 * Loads program titles for filters and selectors.
 * @param scope - `assignedOnly` limits titles to the user's assigned programs; `includeInternal` adds internal staff-work programs.
 * @param opts - Request cancellation options.
 * @example getProgramReferences({ assignedOnly: true }, { signal }) // the user's assigned program titles
 */
export function getProgramReferences({ assignedOnly = false, includeInternal = false }: ProgramReferenceOptions = {}, opts?: RequestOptions) {
  const params = new URLSearchParams();
  if (assignedOnly) params.set('assignedOnly', 'true');
  if (includeInternal) params.set('includeInternal', 'true');
  const path = params.size ? `/reference-data/programs?${params}` : '/reference-data/programs';
  return apiClient.get<ProgramReference[]>(path, opts);
}

/**
 * Loads active staff the user can see, marking those whose records the user can change in the feature.
 * @param feature - Tasks or Hours, which decides both read access and `writable`.
 * @param opts - Request cancellation options.
 * @example getStaffReferences('hours', { signal }) // [{ id, name: 'Avery Lee', role: 'staff', writable: true, ... }]
 */
export function getStaffReferences(feature: StaffReferenceFeature, opts?: RequestOptions) {
  return apiClient.get<StaffReference[]>(`/reference-data/staff?feature=${feature}`, opts);
}

/**
 * Loads every school name for filters and selectors.
 * @param opts - Request cancellation options.
 * @example getSchoolReferences({ signal }) // [{ id, name: 'Central High' }]
 */
export function getSchoolReferences(opts?: RequestOptions) {
  return apiClient.get<SchoolReference[]>('/reference-data/schools', opts);
}

/**
 * Loads every youth's name for selectors such as open-session attendance.
 * @param opts - Request cancellation options.
 * @example getYouthReferences({ signal }) // [{ id, firstName: 'Avery', lastName: 'Lee' }]
 */
export function getYouthReferences(opts?: RequestOptions) {
  return apiClient.get<YouthReference[]>('/reference-data/youth', opts);
}
