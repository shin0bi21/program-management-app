import type { FilterCardCategory, FilterCardOption } from '../../components/FilterCard/types';
import type { CycleReference, NamedReference, ProgramReference, SchoolReference } from './api/referenceData.api';

/**
 * Builds the shared Program filter category, optionally prepending extra choices such as General.
 * @example programFilter(programs, [{ id: 'general', label: 'General' }])
 */
export function programFilter(
  programs: readonly ProgramReference[] | undefined,
  leadingOptions: readonly FilterCardOption[] = [],
): FilterCardCategory<'programIds'> {
  return {
    id: 'programIds',
    label: 'Program',
    options: [
      ...leadingOptions,
      ...(programs ?? []).map(({ id, title }) => ({ id, label: title })),
    ],
  };
}

/**
 * Builds the shared Cycle filter category from cycle reference items.
 * @example cycleFilter(cycleData.data)
 */
export function cycleFilter(
  cycles: readonly Pick<CycleReference, 'id' | 'title'>[] | undefined,
): FilterCardCategory<'cycleIds'> {
  return {
    id: 'cycleIds',
    label: 'Cycle',
    options: (cycles ?? []).map(({ id, title }) => ({ id, label: title })),
  };
}

/**
 * Builds the shared Staff filter category from staff reference items.
 * @example staffFilter(staffData.data)
 */
export function staffFilter(
  staff: readonly NamedReference[] | undefined,
): FilterCardCategory<'staffIds'> {
  return {
    id: 'staffIds',
    label: 'Staff',
    options: (staff ?? []).map(({ id, name }) => ({ id, label: name })),
  };
}

/**
 * Builds the shared School filter category from school reference items.
 * @example schoolFilter(schoolData.data)
 */
export function schoolFilter(
  schools: readonly SchoolReference[] | undefined,
): FilterCardCategory<'schoolIds'> {
  return {
    id: 'schoolIds',
    label: 'School',
    options: (schools ?? []).map(({ id, name }) => ({ id, label: name })),
  };
}
