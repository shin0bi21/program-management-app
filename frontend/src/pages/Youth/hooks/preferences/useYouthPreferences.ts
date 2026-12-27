import { useMemo } from 'react';
import useAccountPreferences from '../../../../common/features/Preferences/account/hooks/useAccountPreferences/useAccountPreferences';
import useDevicePreferences from '../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import { cycleFilter, programFilter, schoolFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../common/features/Preferences/preferences.utils';
import { youthSortKeySchema, type YouthFilters } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

import type { ReferenceDataQuery } from '../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, SchoolReference } from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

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
  const availableProgramIds = availableIds(programData.data, programData);
  const availableCycleIds = availableIds(cycleData.data, cycleData);
  const availableSchoolIds = availableIds(schoolData.data, schoolData);

  const { table } = useDevicePreferences({
    key: 'youth-preferences',
    sortKeys: youthSortKeySchema.options,
    defaultSorting: [{ id: 'firstName', desc: false }],
  });
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'youth-preferences',
    waiting: programData.isLoading || cycleData.isLoading || schoolData.isLoading,
    filters: {
      programIds: preferenceList({ available: availableProgramIds }),
      cycleIds: preferenceList({ available: availableCycleIds }),
      schoolIds: preferenceList({ available: availableSchoolIds }),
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
    table,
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
