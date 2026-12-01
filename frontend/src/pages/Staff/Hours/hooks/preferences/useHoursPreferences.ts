import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import type { DateRange } from '../../../../../common/utils/dateRange';
import usePreferences from '../../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../../common/features/Preferences/hooks/useTableLayout';
import {
  normalizePreferences,
  preferenceOption,
  preferenceOptions,
  preferenceIds,
  preferenceText,
  preferenceSorting,
} from '../../../../../common/features/Preferences/preferences';
import {
  HOURS_CATEGORIES,
  type Hours,
  type HoursCategory,
  type HoursFilters,
  type HoursSortKey,
} from '../../types';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../../common/components/PageContainer/PageContainer.types';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { HoursReferences } from '../data/useHoursReferenceData';

type HoursView = 'calendar' | 'table';

export interface SavedHoursPreferences {
  filters: HoursFilters;
  view: HoursView;
  sorting: ListSort<HoursSortKey>;
}

export interface HoursPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: HoursFilters;
  dateRange: DateRange | undefined;
  view: HoursView;
  setView: (view: HoursView) => void;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<HoursFilters, 'search'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<HoursSortKey>;
    setSorting: (sorting: ListSort<HoursSortKey>) => void;
  };
}

/**
 * Restores Hours preferences and supplies applied filters with cycle-derived calendar bounds.
 * @param references - Reference choices and availability from the Hours reference data hook.
 * @param tableKeys - Supported sort and layout columns.
 * @example Submitting search.apply('workshop') saves the applied hours search.
 */
export default function useHoursPreferences(
  references: HoursReferences,
  tableKeys: readonly HoursSortKey[],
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

  // Saved preferences.
  const { preferences, applyPreferences, ready, error } = usePreferences<SavedHoursPreferences>({
    key: 'hours-filters',
    waiting: loadingDependencies,
    fields: {
      filters: value => normalizePreferences<HoursFilters>({
        search: preferenceText(),
        staffIds: preferenceIds(availableStaffIds),
        programIds: preferenceIds(availableProgramIds),
        categories: preferenceOptions<HoursCategory>(HOURS_CATEGORIES, [], availableCategories),
        types: preferenceOptions<Hours['type']>(['task', 'session', 'regular'], [], availableTypes),
        cycleIds: preferenceIds(availableCycleIds),
      }, value),
      view: preferenceOption(['calendar', 'table'] as const, 'calendar'),
      sorting: preferenceSorting(tableKeys, { key: 'date', direction: 'desc' }),
    },
  });

  // Filter preferences and applied query inputs.
  const filterDefinitions = useMemo(() => [
    {
      id: 'staffIds' as const,
      label: 'Staff',
      options: (staffData.data ?? []).map(({ id, name }) => ({ id, label: name })),
    },
    {
      id: 'programIds' as const,
      label: 'Program',
      options: [
        { id: 'general', label: 'General' },
        ...(programData.data ?? []).map(({ id, title }) => ({ id, label: title })),
      ],
    },
    {
      id: 'cycleIds' as const,
      label: 'Cycle',
      options: (cycleData.data ?? []).map(({ id, title }) => ({ id, label: title })),
    },
    {
      id: 'types' as const,
      label: 'Type',
      options: (types ?? []).map(({ id, name }) => ({ id, label: name })),
    },
    {
      id: 'categories' as const,
      label: 'Category',
      options: (categories ?? []).map(({ id, name }) => ({ id, label: name })),
    },
  ], [categories, cycleData.data, programData.data, staffData.data, types]);

  const appliedFilters = preferences.filters;
  const { search: appliedSearch, ...filterValues } = appliedFilters;
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], appliedFilters.cycleIds),
    [cycleData.data, appliedFilters.cycleIds],
  );

  /**
   * Applies the supplied filter fields using the latest saved-control values.
   * @example applyFilters({ cycleIds: [] }) // clears cycle choices and preserves search
   */
  const applyFilters = (patch: Partial<HoursFilters>): void => {
    applyPreferences(current => ({ filters: { ...current.filters, ...patch } }));
  };

  // View, search, and table preferences.
  const setView = (view: HoursView) => {
    applyPreferences({ view });
  };
  const search = {
    appliedValue: appliedSearch,
    apply: (value: string) => applyFilters({ search: value }),
  };
  const layout = useTableLayout({ key: 'hours-filters', tableKeys });
  const setSorting = (sorting: ListSort<HoursSortKey>) => {
    applyPreferences({ sorting });
  };

  const table = {
    sorting: preferences.sorting,
    setSorting,
    columnWidths: layout.columnWidths,
    setColumnWidths: layout.setColumnWidths,
    hiddenColumns: layout.hiddenColumns,
    setHiddenColumns: layout.setHiddenColumns,
  };

  return {
    ready,
    error,
    appliedFilters,
    dateRange,
    view: preferences.view,
    setView,
    search,
    filters: { values: filterValues, definitions: filterDefinitions, apply: applyFilters },
    table,
  };
}
