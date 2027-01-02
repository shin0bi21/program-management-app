import { useCallback } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getHoursCalendarData } from '../api/hoursCalendar.api';
import type { Hours, HoursFilters } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';

/**
 * Loads complete Hours rows into the calendar range buffer.
 * A saved entry dated outside the selected cycles leaves the calendar.
 * @param filters - Applied page filters for range requests.
 * @param dateRange - Cycle-derived date bounds gating initial loading and buffer resets.
 * @param cycles - Cycle dates used to place saved entries in the filtered calendar.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @example const calendar = useHoursCalendarData(filters, dateRange, cycles)
 */
export default function useHoursCalendarData(
  filters: HoursFilters,
  dateRange: DateRange | undefined,
  cycles: readonly CycleReference[],
  ready = true,
) {
  const loadRange = useCallback((range: DateRange, signal: AbortSignal) => (
    getHoursCalendarData(filters, range, { signal })
  ), [filters]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: entry => entry.staffId,
    getRange: getHoursRange,
    ready,
    dateRange,
    resetKey: JSON.stringify(filters),
    errorMessage: 'Unable to load hours data',
  });
  const { upsertRecord, removeRecord } = calendar;

  const upsertHours = useCallback((entry: Hours) => {
    const inSelectedCycles = filters.cycleIds.length === 0 || cycles.some(cycle => (
      filters.cycleIds.includes(cycle.id) && cycle.startsOn <= entry.date && entry.date <= cycle.endsOn
    ));

    if (inSelectedCycles) upsertRecord(entry);
    else removeRecord(entry);
  }, [cycles, filters.cycleIds, removeRecord, upsertRecord]);

  return { ...calendar, upsertRecord: upsertHours };
}

/** Places an entry on its logged day. @example getHoursRange(entry) // { start: entry.date, end: entry.date } */
export function getHoursRange(entry: Hours) {
  return { start: entry.date, end: entry.date };
}
