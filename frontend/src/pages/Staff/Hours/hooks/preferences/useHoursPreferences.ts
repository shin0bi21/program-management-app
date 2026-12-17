import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceOptions,
  preferenceIds,
} from '../../../../../common/features/Preferences/preferences';
import { hoursCategorySchema, hoursTypeSchema } from '../../../../../../../backend/src/contracts/staff/hours/hours.schemas';
import type { HoursFilters } from '../../types';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import type { HoursReferenceData } from '../../api/hours.api';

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
  const types = hoursData.data?.types;
  const loadingDependencies = hoursData.isLoading || staffData.isLoading || programData.isLoading || cycleData.isLoading;

  // Unavailable choices preserve saved selections; confirmed empty choices clear them.
  const availableStaffIds = availableIds(staffData.data, loadingDependencies || Boolean(staffData.error));
  const availableProgramIds = availableIds(programData.data, loadingDependencies || Boolean(programData.error));
  const availableCycleIds = availableIds(cycleData.data, loadingDependencies || Boolean(cycleData.error));
  const availableCategories = !loadingDependencies && !hoursData.error
    ? (categories ?? []).map(category => category.id)
    : null;
  const availableTypes = !loadingDependencies && !hoursData.error
    ? (types ?? []).map(type => type.id)
    : null;

  const { view, setView } = useViewPreference('hours-filters', 'calendar');
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'hours-filters',
    waiting: loadingDependencies,
    filters: {
      staffIds: preferenceIds(availableStaffIds),
      programIds: preferenceIds(availableProgramIds),
      categories: preferenceOptions(hoursCategorySchema.options, [], availableCategories),
      types: preferenceOptions(hoursTypeSchema.options, [], availableTypes),
      cycleIds: preferenceIds(availableCycleIds),
    },
  });

  const filterDefinitions = useMemo(() => [
    staffFilter(staffData.data),
    programFilter(programData.data),
    cycleFilter(cycleData.data),
    { id: 'types' as const, label: 'Type', options: (types ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'categories' as const, label: 'Category', options: (categories ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [categories, cycleData.data, programData.data, staffData.data, types]);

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
