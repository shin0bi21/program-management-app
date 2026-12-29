import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { ProgramScope } from '../../../../../../backend/src/common/contracts/programScope.schemas';
import {
  getCycleReferences,
  getProgramCategoryReferences,
  getProgramReferences,
  getSchoolReferences,
  getStaffReferences,
  getYouthReferences,
} from '../api/referenceData.api';
import type { StaffReferenceFeature } from '../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { ProgramReferenceQuery } from '../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';

export type ReferenceDataQuery<T> = Pick<UseQueryResult<T>, 'data' | 'isLoading' | 'error'>;

export const referenceDataKeys = {
  accounts: ['reference-data', 'accounts'] as const,
  cycles: ['reference-data', 'cycles'] as const,
  programCategories: (programId?: string) => ['reference-data', 'program-categories', programId] as const,
  sessionNoteCategories: ['reference-data', 'session-note-categories'] as const,
  sessionScheduling: ['reference-data', 'session-scheduling'] as const,
  programs: (scope?: ProgramScope, includeInternal = false) => [
    'reference-data', 'programs', scope, ...(includeInternal ? [{ includeInternal }] : []),
  ] as const,
  staff: (feature?: StaffReferenceFeature) => ['reference-data', 'staff', feature] as const,
  schools: ['reference-data', 'schools'] as const,
  youth: ['reference-data', 'youth'] as const,
  youthProfileNoteCategories: ['reference-data', 'youth-profile-note-categories'] as const,
};

interface YouthReferenceOptions {
  enabled?: boolean;
}

/**
 * Supplies the shared cycle choices, including their date bounds and state.
 * @example const { data: cycles = [] } = useCycleReferences();
 */
export function useCycleReferences() {
  return useQuery({
    queryKey: referenceDataKeys.cycles,
    queryFn: ({ signal }) => getCycleReferences({ signal }),
  });
}

interface ProgramCategoryReferenceOptions {
  enabled?: boolean;
}

/**
 * Supplies program categories in display order, optionally scoped to one program's enabled set.
 * @param programId - When supplied, restricts results to categories enabled for that program.
 * @param options.enabled - Whether to load the choices now; callers waiting on a program selection pass false.
 * @example const { data: categories = [] } = useProgramCategoryReferences(programId, { enabled: Boolean(programId) });
 */
export function useProgramCategoryReferences(
  programId?: string,
  { enabled = true }: ProgramCategoryReferenceOptions = {},
) {
  return useQuery({
    queryKey: referenceDataKeys.programCategories(programId),
    queryFn: ({ signal }) => getProgramCategoryReferences(programId, { signal }),
    enabled,
  });
}

/**
 * Supplies program titles, cached separately for each assigned and internal scope.
 * @param query - Assignment scope and whether to include internal programs.
 * @example const { data: programs = [] } = useProgramReferences({ scope: 'assigned' });
 */
export function useProgramReferences(query: Partial<ProgramReferenceQuery> = {}) {
  return useQuery({
    queryKey: referenceDataKeys.programs(query.scope, query.includeInternal),
    queryFn: ({ signal }) => getProgramReferences(query, { signal }),
  });
}

/**
 * Supplies active staff, cached separately for everyone and for each feature.
 * @param feature - Limits the list to visible staff and sets `writable`; omit to list everyone as not writable.
 * @example const { data: staff = [] } = useStaffReferences(); // every active staff member
 * @example const { data: staff = [] } = useStaffReferences('hours'); // staff whose hours the user can see
 */
export function useStaffReferences(feature?: StaffReferenceFeature) {
  return useQuery({
    queryKey: referenceDataKeys.staff(feature),
    queryFn: ({ signal }) => getStaffReferences(feature, { signal }),
  });
}

/**
 * Supplies the shared school choices.
 * @example const { data: schools = [] } = useSchoolReferences();
 */
export function useSchoolReferences() {
  return useQuery({
    queryKey: referenceDataKeys.schools,
    queryFn: ({ signal }) => getSchoolReferences({ signal }),
  });
}

/**
 * Supplies every youth's name for selectors.
 * @param options.enabled - Whether to load the choices now; a consumer that may not need them passes false.
 * @example const youthQuery = useYouthReferences({ enabled: isOpenRoster });
 */
export function useYouthReferences({ enabled = true }: YouthReferenceOptions = {}) {
  return useQuery({
    queryKey: referenceDataKeys.youth,
    queryFn: ({ signal }) => getYouthReferences({ signal }),
    enabled,
  });
}
