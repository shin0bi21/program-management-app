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
import type { ProgramReferenceQuery, StaffReferenceFeature } from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

export type ReferenceDataQuery<T> = Pick<UseQueryResult<T>, 'data' | 'isLoading' | 'error'>;

export const referenceDataKeys = {
  cycles: ['reference-data', 'cycles'] as const,
  programCategories: ['reference-data', 'program-categories'] as const,
  sessionScheduling: ['reference-data', 'session-scheduling'] as const,
  programs: (scope?: ProgramScope, includeInternal = false) => [
    'reference-data', 'programs', scope, ...(includeInternal ? [{ includeInternal }] : []),
  ] as const,
  staff: (feature: StaffReferenceFeature) => ['reference-data', 'staff', feature] as const,
  schools: ['reference-data', 'schools'] as const,
  youth: ['reference-data', 'youth'] as const,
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

/**
 * Supplies all program categories in display order.
 * @example const { data: categories = [] } = useProgramCategoryReferences();
 */
export function useProgramCategoryReferences() {
  return useQuery({
    queryKey: referenceDataKeys.programCategories,
    queryFn: ({ signal }) => getProgramCategoryReferences({ signal }),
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
 * Supplies visible staff for one feature, cached separately because `writable` differs by feature.
 * @param feature - Tasks or Hours, which decides both read access and `writable`.
 * @example const { data: staff = [] } = useStaffReferences('hours');
 */
export function useStaffReferences(feature: StaffReferenceFeature) {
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
