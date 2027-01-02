import { useCallback } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getTaskCalendarData } from '../api/taskCalendar.api';
import type { Task, TaskFilters } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Loads complete task rows into the calendar range buffer.
 * A saved task whose status no longer matches the filters leaves the calendar.
 * @param filters - Applied page filters for range requests.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @param dateRange - Cycle-derived date bounds gating initial loading and buffer resets.
 * @example const calendar = useTaskCalendarData(filters)
 */
export default function useTaskCalendarData(
  filters: TaskFilters,
  ready = true,
  dateRange?: DateRange,
) {
  const loadRange = useCallback((range: DateRange, signal: AbortSignal) => (
    getTaskCalendarData(filters, range, { signal })
  ), [filters]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: task => task.staffId,
    getRange: getTaskRange,
    ready,
    dateRange,
    resetKey: JSON.stringify(filters),
    errorMessage: 'Unable to load task calendar data',
  });
  const { upsertRecord, removeRecord } = calendar;

  const upsertTask = useCallback((task: Task) => {
    if (filters.statuses.length && !filters.statuses.includes(task.status)) removeRecord(task);
    else upsertRecord(task);
  }, [filters.statuses, removeRecord, upsertRecord]);

  return { ...calendar, upsertRecord: upsertTask };
}

/** Gets the inclusive dates occupied by a task. @example getTaskRange(task) // { start: task.startDate, end: task.dueDate } */
export function getTaskRange(task: Task) {
  return { start: task.startDate, end: task.dueDate };
}
