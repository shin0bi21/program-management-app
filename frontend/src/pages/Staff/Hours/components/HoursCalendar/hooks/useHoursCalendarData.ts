import { useCallback, useEffect } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getHoursCalendarData } from '../api/hoursCalendar.api';
import type useHoursActions from '../../../hooks/actions/useHoursActions';
import type { Hours, HoursFilters } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';

/**
 * Loads complete Hours rows into the calendar range buffer.
 * Registers mutation callbacks for the mounted view and removes them on teardown.
 * @param filters - Applied page filters, also used to scope mutation placement.
 * @param dateRange - Date bounds derived from cycles.
 * @param cycles - Cycle dates used to place saved entries in the filtered calendar.
 * @param calendarCacheRef - Actions-owned ref populated while this calendar is mounted.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @example const calendar = useHoursCalendarData(filters, dateRange, cycles, calendarCacheRef)
 */
export default function useHoursCalendarData(
  filters: HoursFilters,
  dateRange: DateRange | null | undefined,
  cycles: readonly CycleReference[],
  calendarCacheRef: ReturnType<typeof useHoursActions>['calendarCacheRef'],
  ready = true,
) {
  const loadRange = useCallback(async (range: DateRange, signal: AbortSignal) => {
    if (!dateRange) return [];

    return getHoursCalendarData({ filters, dateRange }, range, { signal });
  }, [filters, dateRange]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: entry => entry.staffId,
    getRange: getHoursRange,
    enabled: ready && Boolean(dateRange),
    rangeKey: dateRange ? `${dateRange.start}:${dateRange.end}` : '',
    resetKey: JSON.stringify(filters),
    errorMessage: 'Unable to load hours data',
  });
  const { upsertRecord, removeRecord } = calendar;

  useEffect(() => {
    const selectedCycles = cycles.filter(cycle => filters.cycleIds.includes(cycle.id));
    calendarCacheRef.current = {
      upsert: (entry) => {
        const outsideSelectedCycles = filters.cycleIds.length > 0
          && !selectedCycles.some(cycle => cycle.startsOn <= entry.date && entry.date <= cycle.endsOn);

        if (outsideSelectedCycles) {
          removeRecord(entry);
          return;
        }

        upsertRecord(entry);
      },
      remove: removeRecord,
    };

    return () => {
      calendarCacheRef.current = null;
    };
  }, [calendarCacheRef, cycles, filters.cycleIds, removeRecord, upsertRecord]);

  return calendar;
}

/** Places an entry on its logged day. @example getHoursRange(entry) // { start: entry.date, end: entry.date } */
export function getHoursRange(entry: Hours) {
  return { start: entry.date, end: entry.date };
}
