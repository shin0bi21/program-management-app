import { useMemo } from 'react';
import useAccountPreferences from '../../../../common/features/Preferences/account/useAccountPreferences';
import { cycleFilter, programFilter, schoolFilter } from '../../../../common/features/referenceData/filters';
import {
  preferenceIds,
  type PagePreferences,
} from '../../../../common/features/Preferences/preferences';
import type { YouthFilters } from '../../types';

import type { YouthReferences } from '../data/useYouthReferenceData';

export type YouthPreferences = PagePreferences<YouthFilters>;

/**
 * Restores youth preferences and supplies applied filters.
 * @param references - Available programs, cycles, and schools and dependency status.
 * @example useYouthPreferences({ programData, cycleData, schoolData })
 */
export default function useYouthPreferences({
  programData,
  cycleData,
  schoolData,
}: YouthReferences): YouthPreferences {
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'youth-profile-filters',
    waiting: programData.isLoading || cycleData.isLoading || schoolData.isLoading,
    filters: {
      programIds: preferenceIds(
        programData.isLoading || programData.error ? undefined : (programData.data ?? []).map(program => program.id),
      ),
      cycleIds: preferenceIds(
        cycleData.isLoading || cycleData.error ? undefined : (cycleData.data ?? []).map(cycle => cycle.id),
      ),
      schoolIds: preferenceIds(
        schoolData.isLoading || schoolData.error ? undefined : (schoolData.data ?? []).map(school => school.id),
      ),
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
      apply: search => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: filters => applyPreferences({ filters }),
    },
  };
}
