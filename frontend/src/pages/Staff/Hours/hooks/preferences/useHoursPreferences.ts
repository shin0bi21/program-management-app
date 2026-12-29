import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { hoursSortKeySchema } from '../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { programCategorySchema } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programCategoryReferenceData.schemas';
import type { HoursFilters, HoursReferenceData } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';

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

  const { view, setView } = useViewPreference('hours-preferences', 'calendar');
  const table = useTablePreferences({
    key: 'hours-preferences',
    sortKeys: hoursSortKeySchema.options,
    defaultSorting: [{ id: 'date', desc: true }],
  });
  const search = useSearchPreference('hours-preferences');
  const filters = useFilterPreferences({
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
    () => ({ search: search.appliedValue, ...filters.values }),
    [filters.values, search.appliedValue],
  );
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], filters.values.cycleIds),
    [cycleData.data, filters.values.cycleIds],
  );

  return {
    ready: search.ready && filters.ready,
    error: search.error ?? filters.error,
    table,
    appliedFilters,
    dateRange,
    view,
    setView,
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
