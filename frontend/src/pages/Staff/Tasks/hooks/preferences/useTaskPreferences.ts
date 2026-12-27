import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

import useAccountPreferences from '../../../../../common/features/Preferences/account/hooks/useAccountPreferences/useAccountPreferences';
import useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import { taskSortKeySchema } from '../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { programCategorySchema } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import { taskStatusSchema, type TaskFilters, type TaskReferenceData } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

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
  const availableCycleIds = availableIds(cycleData.data, cycleData);
  const availableStaffIds = availableIds(staffData.data, staffData);
  const availableProgramIds = availableIds(programData.data, programData);
  const availableCategories = availableIds(taskData.data?.categories, taskData);
  const availableStatuses = availableIds(taskData.data?.statuses, taskData);

  const { view, setView, table } = useDevicePreferences({
    key: 'task-preferences',
    sortKeys: taskSortKeySchema.options,
    defaultSorting: [{ id: 'startDate', desc: false }],
    defaultView: 'calendar',
  });
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'task-preferences',
    waiting: taskData.isLoading || cycleData.isLoading || staffData.isLoading || programData.isLoading,
    filters: {
      cycleIds: preferenceList({ available: availableCycleIds }),
      staffIds: preferenceList({ available: availableStaffIds }),
      programIds: preferenceList({ available: availableProgramIds }),
      categories: preferenceList({ allowed: programCategorySchema.options, available: availableCategories }),
      statuses: preferenceList({ allowed: taskStatusSchema.options, available: availableStatuses }),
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
