import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';

import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { taskSortKeySchema } from '../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';
import { cycleFilter, programFilter, staffFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { programCategorySchema } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programCategoryReferenceData.schemas';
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

  const { view, setView } = useViewPreference('task-preferences', 'calendar');
  const table = useTablePreferences({
    key: 'task-preferences',
    sortKeys: taskSortKeySchema.options,
    defaultSorting: [{ id: 'startDate', desc: false }],
  });
  const search = useSearchPreference('task-preferences');
  const filters = useFilterPreferences({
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
