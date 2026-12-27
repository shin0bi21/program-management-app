import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import useAccountPreferences from '../../../../../common/features/Preferences/account/hooks/useAccountPreferences/useAccountPreferences';
import useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import { hoursSortKeySchema } from '../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { programCategorySchema } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { HoursFilters, HoursReferenceData } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

export interface SavedHoursPreferences {
  search: string;
  filters: Omit<HoursFilters, 'search'>;
}

interface HoursReferences {
  hoursData: ReferenceDataQuery<HoursReferenceData>;
  staffData: ReferenceDataQuery<StaffReference[]>;
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Restores Hours preferences and supplies applied filters with cycle-derived calendar bounds.
 * @param references - Reference choices and availability from the Hours reference data hook.
 * @example Submitting search.apply('workshop') saves the applied hours search.
 */
export default function useHoursPreferences(
  references: HoursReferences,
) {
  const { hoursData, staffData, programData, cycleData } = references;
  const categories = hoursData.data?.categories;
  const loadingDependencies = hoursData.isLoading || staffData.isLoading || programData.isLoading || cycleData.isLoading;

  // Unavailable choices preserve saved selections; confirmed empty choices clear them.
  const availableStaffIds = availableIds(staffData.data, staffData);
  const availableProgramIds = availableIds(programData.data, programData);
  const availableCycleIds = availableIds(cycleData.data, cycleData);
  const availableCategories = availableIds(categories, hoursData);

  const { view, setView, table } = useDevicePreferences({
    key: 'hours-preferences',
    sortKeys: hoursSortKeySchema.options,
    defaultSorting: [{ id: 'date', desc: true }],
    defaultView: 'calendar',
  });
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'hours-preferences',
    waiting: loadingDependencies,
    filters: {
      staffIds: preferenceList({ available: availableStaffIds }),
      programIds: preferenceList({ available: availableProgramIds }),
      categories: preferenceList({ allowed: programCategorySchema.options, available: availableCategories }),
      cycleIds: preferenceList({ available: availableCycleIds }),
    },
  });

  const filterDefinitions = useMemo(() => [
    staffFilter(staffData.data),
    programFilter(programData.data),
    cycleFilter(cycleData.data),
    { id: 'categories' as const, label: 'Category', options: (categories ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [categories, cycleData.data, programData.data, staffData.data]);

  const appliedFilters = useMemo(
    () => ({ search: preferences.search, ...preferences.filters }),
    [preferences.filters, preferences.search],
  );
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], preferences.filters.cycleIds),
    [cycleData.data, preferences.filters.cycleIds],
  );

  return {
    ready,
    error,
    table,
    appliedFilters,
    dateRange,
    view,
    setView,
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
