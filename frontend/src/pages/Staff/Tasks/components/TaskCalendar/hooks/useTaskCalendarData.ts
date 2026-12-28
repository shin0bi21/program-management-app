import { useCallback, useEffect } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getTasksCalendarData } from '../api/taskCalendar.api';
import type useTaskActions from '../../../hooks/actions/useTaskActions';
import type { Task, TaskFilters } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Loads complete task rows into the calendar range buffer.
 * Registers mutation callbacks for the mounted view and removes them on teardown.
 * @param filters - Applied page filters for range requests.
 * @param calendarCacheRef - Actions-owned ref populated while this calendar is mounted.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @param dateRange - Cycle-derived date bounds gating initial loading and buffer resets.
 * @example const calendar = useTaskCalendarData(filters, calendarCacheRef)
 */
export default function useTaskCalendarData(
  filters: TaskFilters,
  calendarCacheRef: ReturnType<typeof useTaskActions>['calendarCacheRef'],
  ready = true,
  dateRange?: DateRange | null,
) {
  const loadRange = useCallback((range: DateRange, signal: AbortSignal) => (
    getTasksCalendarData(filters, range, { signal })
  ), [filters]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: task => task.staffId,
    getRange: getTaskRange,
    enabled: ready && Boolean(dateRange),
    rangeKey: dateRange ? `${dateRange.start}:${dateRange.end}` : '',
    resetKey: JSON.stringify(filters),
    errorMessage: 'Unable to load task calendar data',
  });
  const { upsertRecord, removeRecord } = calendar;

  useEffect(() => {
    calendarCacheRef.current = {
      upsert: task => {
        if (filters.statuses.length && !filters.statuses.includes(task.status)) {
          removeRecord(task);
          return;
        }
        upsertRecord(task);
      },
      remove: removeRecord,
    };

    return () => {
      calendarCacheRef.current = null;
    };
  }, [calendarCacheRef, filters.statuses, removeRecord, upsertRecord]);

  return calendar;
}

/** Gets the inclusive dates occupied by a task. @example getTaskRange(task) // { start: task.startDate, end: task.dueDate } */
export function getTaskRange(task: Task) {
  return { start: task.startDate, end: task.dueDate };
}
