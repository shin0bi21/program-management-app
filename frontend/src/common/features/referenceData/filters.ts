import type { FilterCardCategory } from '../../components/FilterCard/types';
import type { SchoolReference } from '../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';
import type { StaffReference } from '../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference } from '../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';

/**
 * Builds the shared Program filter category from program reference items.
 * @example programFilter(programData.data)
 */
export function programFilter(
  programs: readonly ProgramReference[] | undefined,
): FilterCardCategory<'programIds'> {
  return {
    id: 'programIds',
    label: 'Program',
    options: (programs ?? []).map(({ id, title }) => ({ id, label: title })),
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
  staff: readonly Pick<StaffReference, 'id' | 'firstName' | 'lastName'>[] | undefined,
): FilterCardCategory<'staffIds'> {
  return {
    id: 'staffIds',
    label: 'Staff',
    options: (staff ?? []).map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` })),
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
