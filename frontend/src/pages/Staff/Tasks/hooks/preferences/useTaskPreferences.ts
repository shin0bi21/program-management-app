import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import type { TaskReferenceData } from '../../api/tasks.api';

import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceOptions,
  preferenceIds,
} from '../../../../../common/features/Preferences/preferences';
import { hoursCategorySchema } from '../../../../../../../backend/src/contracts/staff/hours/hours.schemas';
import { taskStateSchema } from '../../../../../../../backend/src/contracts/staff/tasks/task.schemas';
import type { TaskFilters } from '../../types';

export interface SavedTaskPreferences {
  search: string;
  filters: Omit<TaskFilters, 'search'>;
}

interface TaskReferences {
  taskData: ReferenceDataQuery<TaskReferenceData>;
  staffData: ReferenceDataQuery<StaffReference[]>;
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Restores Task preferences and supplies applied request filters with derived calendar bounds.
 * @param references - Task reference choices and availability.
 * @example Submitting search.apply('workshop') saves the applied task search.
 */
export default function useTaskPreferences(
  references: TaskReferences,
) {
  const { taskData, staffData, programData, cycleData } = references;
  const options = taskData.isLoading || taskData.error ? undefined : taskData.data;
  const availableCycleIds = availableIds(cycleData.data, cycleData.isLoading || Boolean(cycleData.error));
  const availableStaffIds = availableIds(staffData.data, staffData.isLoading || Boolean(staffData.error));
  const availableProgramIds = availableIds(programData.data, programData.isLoading || Boolean(programData.error));

  const { view, setView } = useViewPreference('task-preferences', 'calendar');
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'task-preferences',
    waiting: taskData.isLoading || cycleData.isLoading || staffData.isLoading || programData.isLoading,
    filters: {
      cycleIds: preferenceIds(availableCycleIds),
      staffIds: preferenceIds(availableStaffIds),
      programIds: preferenceIds(availableProgramIds),
      categories: preferenceOptions(
        hoursCategorySchema.options,
        [],
        options?.categories.map(category => category.id) ?? null,
      ),
      statuses: preferenceOptions(
        taskStateSchema.options,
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
