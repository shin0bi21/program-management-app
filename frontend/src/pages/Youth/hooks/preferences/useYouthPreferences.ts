import { useMemo } from 'react';
import useAccountPreferences from '../../../../common/features/Preferences/account/useAccountPreferences';
import { cycleFilter, programFilter, schoolFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceIds,
} from '../../../../common/features/Preferences/preferences';
import type { YouthFilters } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

import type { ReferenceDataQuery } from '../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, SchoolReference } from '../../../../../../backend/src/features/referenceData/common/contracts/referenceData.schemas';

interface YouthReferences {
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
  schoolData: ReferenceDataQuery<SchoolReference[]>;
}

/**
 * Restores youth preferences and supplies applied filters.
 * @param references - Available programs, cycles, and schools and dependency status.
 * @example useYouthPreferences({ programData, cycleData, schoolData })
 */
export default function useYouthPreferences({
  programData,
  cycleData,
  schoolData,
}: YouthReferences) {
  const availableProgramIds = availableIds(programData.data, programData.isLoading || Boolean(programData.error));
  const availableCycleIds = availableIds(cycleData.data, cycleData.isLoading || Boolean(cycleData.error));
  const availableSchoolIds = availableIds(schoolData.data, schoolData.isLoading || Boolean(schoolData.error));

  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'youth-profile-filters',
    waiting: programData.isLoading || cycleData.isLoading || schoolData.isLoading,
    filters: {
      programIds: preferenceIds(availableProgramIds),
      cycleIds: preferenceIds(availableCycleIds),
      schoolIds: preferenceIds(availableSchoolIds),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programData.data),
    cycleFilter(cycleData.data),
    schoolFilter(schoolData.data),
  ], [programData.data, cycleData.data, schoolData.data]);

  const appliedFilters = useMemo<YouthFilters>(
    () => ({ search: preferences.search, ...preferences.filters }),
    [preferences.filters, preferences.search],
  );

  return {
    ready,
    error,
    appliedFilters,
    search: {
      appliedValue: preferences.search,
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: (filters: Partial<typeof preferences.filters>) => applyPreferences({ filters }),
    },
  };
}
