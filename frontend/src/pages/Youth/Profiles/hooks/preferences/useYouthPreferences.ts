import { useMemo } from 'react';
import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import { cycleFilter, programFilter, schoolFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import type { YouthFilters } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { youthSortKeySchema } from '../../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';

import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { SchoolReference } from '../../../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';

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

  const table = useTablePreferences({
    key: 'youth-preferences',
    sortKeys: youthSortKeySchema.options,
    defaultSorting: [{ id: 'firstName', desc: false }],
  });
  const search = useSearchPreference('youth-preferences');
  const filters = useFilterPreferences({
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
    () => ({ search: search.appliedValue, ...filters.values }),
    [filters.values, search.appliedValue],
  );

  return {
    ready: search.ready && filters.ready,
    error: search.error ?? filters.error,
    table,
    appliedFilters,
    search: {
      appliedValue: search.appliedValue,
      apply: search.apply,
    },
    filters: {
      values: filters.values,
      definitions: filterDefinitions,
      apply: filters.apply,
    },
  };
}
