import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import type { TaskReferences } from '../data/useTaskReferenceData';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { PageView } from '../../../../../common/components/PageContainer/PageContainer.types';

import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  preferenceOptions,
  preferenceIds,
  type PagePreferences,
} from '../../../../../common/features/Preferences/preferences';
import { HOURS_CATEGORIES } from '../../../Hours/types';

import {
  type TaskStatus,
  type TaskFilters,
} from '../../types';

export interface SavedTaskPreferences {
  search: string;
  filters: Omit<TaskFilters, 'search'>;
}

export interface TaskPreferences extends PagePreferences<TaskFilters> {
  dateRange: DateRange | undefined;
  view: PageView;
  setView: (view: PageView) => void;
}

/**
 * Restores Task preferences and supplies applied request filters with derived calendar bounds.
 * @param references - Task reference choices and availability.
 * @example Submitting search.apply('workshop') saves the applied task search.
 */
export default function useTaskPreferences(
  references: TaskReferences,
): TaskPreferences {
  const { taskData, staffData, programData, cycleData } = references;
  const options = taskData.isLoading || taskData.error ? undefined : taskData.data;

  const { view, setView } = useViewPreference('task-preferences', 'calendar');
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'task-preferences',
    waiting: taskData.isLoading || cycleData.isLoading || staffData.isLoading || programData.isLoading,
    filters: {
      cycleIds: preferenceIds(cycleData.isLoading || cycleData.error ? undefined : (cycleData.data ?? []).map(cycle => cycle.id)),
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
    },
  });

  const filterDefinitions = useMemo(() => [
    staffFilter(staffData.data),
    programFilter(programData.data),
    cycleFilter(cycleData.data),
    { id: 'categories' as const, label: 'Category', options: (taskData.data?.categories ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'statuses' as const, label: 'Status', options: (taskData.data?.statuses ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [taskData.data, cycleData.data, staffData.data, programData.data]);

  const appliedFilters = useMemo<TaskFilters>(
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
