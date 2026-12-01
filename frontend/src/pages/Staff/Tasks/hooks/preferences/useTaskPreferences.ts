import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import type { TaskReferences } from '../data/useTaskReferenceData';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../../common/components/PageContainer/PageContainer.types';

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
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import { HOURS_CATEGORIES } from '../../../Hours/types';

import {
  type TaskStatus,
  type TaskSortKey,
  type TaskFilters,
} from '../../types';

type TaskView = 'calendar' | 'table';

export interface SavedTaskPreferences {
  filters: TaskFilters;
  view: TaskView;
  sorting: ListSort<TaskSortKey>;
}

export interface TaskPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: TaskFilters;
  dateRange: DateRange | undefined;
  view: TaskView;
  setView: (view: TaskView) => void;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<TaskFilters, 'search'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<TaskSortKey>;
    setSorting: (sorting: ListSort<TaskSortKey>) => void;
  };
}

/**
 * Restores Task preferences and supplies applied request filters with derived calendar bounds.
 * @param referenceData - Task reference choices and availability.
 * @param tableKeys - Supported sort and layout columns.
 * @example Submitting search.apply('workshop') saves the applied task search.
 */
export default function useTaskPreferences(
  referenceData: TaskReferences,
  tableKeys: readonly TaskSortKey[],
): TaskPreferences {
  const { taskData, staffData, programData, cycleData } = referenceData;
  const options = taskData.isLoading || taskData.error ? undefined : taskData.data;
  const layout = useTableLayout({ key: 'task-preferences', tableKeys });
  const { preferences, applyPreferences, ready, error } = usePreferences<SavedTaskPreferences>({
    key: 'task-preferences',
    waiting: taskData.isLoading || cycleData.isLoading || staffData.isLoading || programData.isLoading,
    fields: {
      filters: value => normalizePreferences<TaskFilters>({
        cycleIds: preferenceIds(cycleData.isLoading || cycleData.error ? undefined : (cycleData.data ?? []).map(cycle => cycle.id)),
        search: preferenceText(),
        staffIds: preferenceIds(staffData.isLoading || staffData.error ? undefined : (staffData.data ?? []).map(staffMember => staffMember.id)),
        programIds: preferenceIds(programData.isLoading || programData.error ? undefined : (programData.data ?? []).map(program => program.id)),
        categories: preferenceOptions(
          HOURS_CATEGORIES,
          [],
          options?.categories.map(category => category.id) ?? null,
        ),
        statuses: preferenceOptions<TaskStatus>(
          ['upcoming', 'in_progress', 'overdue', 'completed', 'cancelled'],
          [],
          options?.statuses.map(status => status.id) ?? null,
        ),
      }, value),
      view: preferenceOption(['calendar', 'table'] as const, 'calendar'),
      sorting: preferenceSorting(tableKeys, { key: 'startDate', direction: 'asc' }),
    },
  });

  // View preference.
  const setView = (view: TaskView) => {
    applyPreferences({ view });
  };

  // Filter preferences.
  const filterDefinitions = useMemo(() => [
    {
      id: 'staffIds' as const,
      label: 'Staff',
      options: (staffData.data ?? []).map(({ id, name }) => ({ id, label: name })),
    },
    {
      id: 'programIds' as const,
      label: 'Program',
      options: (programData.data ?? []).map(({ id, title }) => ({ id, label: title })),
    },
    { id: 'cycleIds' as const, label: 'Cycle', options: (cycleData.data ?? []).map(({ id, title }) => ({ id, label: title })) },
    { id: 'categories' as const, label: 'Category', options: (taskData.data?.categories ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'statuses' as const, label: 'Status', options: (taskData.data?.statuses ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [taskData.data, cycleData.data, staffData.data, programData.data]);

  const appliedFilters = preferences.filters;
  const { search, ...filterValues } = appliedFilters;
  /**
   * Applies the supplied filter fields using the latest saved-control values.
   * @example applyFilters({ cycleIds: [] }) // clears cycle choices and preserves search
   */
  const applyFilters = (patch: Partial<TaskFilters>): void => {
    applyPreferences(current => ({ filters: { ...current.filters, ...patch } }));
  };
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], appliedFilters.cycleIds),
    [cycleData.data, appliedFilters.cycleIds],
  );

  // Table sorting.
  const setSorting = (sorting: ListSort<TaskSortKey>) => {
    applyPreferences({ sorting });
  };

  return {
    ready,
    error,
    appliedFilters,
    dateRange,

    view: preferences.view,
    setView,

    search: {
      appliedValue: search,
      apply: (value: string) => applyFilters({ search: value }),
    },

    filters: {
      values: filterValues,
      definitions: filterDefinitions,
      apply: applyFilters,
    },

    table: {
      sorting: preferences.sorting,
      setSorting,
      columnWidths: layout.columnWidths,
      setColumnWidths: layout.setColumnWidths,
      hiddenColumns: layout.hiddenColumns,
      setHiddenColumns: layout.setHiddenColumns,
    },
  };
}
