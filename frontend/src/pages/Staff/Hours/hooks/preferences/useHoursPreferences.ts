import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import type { DateRange } from '../../../../../common/utils/dateRange';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  preferenceOptions,
  preferenceIds,
  type PagePreferences,
} from '../../../../../common/features/Preferences/preferences';
import {
  HOURS_CATEGORIES,
  type Hours,
  type HoursCategory,
  type HoursFilters,
} from '../../types';
import type { PageView } from '../../../../../common/components/PageContainer/PageContainer.types';
import type { HoursReferences } from '../data/useHoursReferenceData';

export interface SavedHoursPreferences {
  search: string;
  filters: Omit<HoursFilters, 'search'>;
}

export interface HoursPreferences extends PagePreferences<HoursFilters> {
  dateRange: DateRange | undefined;
  view: PageView;
  setView: (view: PageView) => void;
}

/**
 * Restores Hours preferences and supplies applied filters with cycle-derived calendar bounds.
 * @param references - Reference choices and availability from the Hours reference data hook.
 * @example Submitting search.apply('workshop') saves the applied hours search.
 */
export default function useHoursPreferences(
  references: HoursReferences,
): HoursPreferences {
  const { hoursData, staffData, programData, cycleData } = references;
  const categories = hoursData.data?.categories;
  const types = hoursData.data?.types;
  const loadingDependencies = hoursData.isLoading || staffData.isLoading || programData.isLoading || cycleData.isLoading;

  // Unavailable choices preserve saved selections; confirmed empty choices clear them.
  const availableStaffIds = !loadingDependencies && !staffData.error
    ? (staffData.data ?? []).map(member => member.id)
    : undefined;
  const availableProgramIds = !loadingDependencies && !programData.error
    ? ['general', ...(programData.data ?? []).map(program => program.id)]
    : undefined;
  const availableCycleIds = !loadingDependencies && !cycleData.error
    ? (cycleData.data ?? []).map(cycle => cycle.id)
    : undefined;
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
      categories: preferenceOptions<HoursCategory>(HOURS_CATEGORIES, [], availableCategories),
      types: preferenceOptions<Hours['type']>(['task', 'session', 'regular'], [], availableTypes),
      cycleIds: preferenceIds(availableCycleIds),
    },
  });

  const filterDefinitions = useMemo(() => [
    staffFilter(staffData.data),
    programFilter(programData.data, [{ id: 'general', label: 'General' }]),
    cycleFilter(cycleData.data),
    { id: 'types' as const, label: 'Type', options: (types ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'categories' as const, label: 'Category', options: (categories ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [categories, cycleData.data, programData.data, staffData.data, types]);

  const appliedFilters = useMemo<HoursFilters>(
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
      apply: search => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: filters => applyPreferences({ filters }),
    },
  };
}
