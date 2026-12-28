import { useCallback, useEffect } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { PeriodRange } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/DataBuffer';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getHoursCalendarData } from '../api/hoursCalendar.api';
import type useHoursActions from '../../../hooks/actions/useHoursActions';
import type { HoursFilters, Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

/** Identifies an entry in the calendar buffer. @example getHoursItemId({ id: 'hours-1' }) // 'hours-1' */
const getHoursItemId = (item: Hours) => item.id;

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
  const loadRange = useCallback(async ({ start, end }: PeriodRange, signal: AbortSignal) => {
    if (!dateRange) return {};

    const rows = await getHoursCalendarData({ filters, dateRange }, { start: start.key, end: end.key }, { signal });
    signal.throwIfAborted();
    const index: Record<string, Record<string, Hours[]>> = {};

    for (const entry of rows) {
      const periods = index[entry.staffId] ??= {};
      const items = periods[entry.date] ??= [];
      items.push(entry);
    }
    return index;
  }, [filters, dateRange]);

  const calendar = useDataBuffer({
    load: loadRange,
    getItemId: getHoursItemId,
    enabled: ready && Boolean(dateRange),
    rangeKey: dateRange ? `${dateRange.start}:${dateRange.end}` : '',
    resetKey: JSON.stringify(filters),
    errorMessage: 'Unable to load hours data',
  });
  const { upsertItem, removeItem } = calendar;

  useEffect(() => {
    const selectedCycles = cycles.filter(cycle => filters.cycleIds.includes(cycle.id));
    calendarCacheRef.current = {
      upsert: (entry) => {
        const outsideSelectedCycles = filters.cycleIds.length > 0
          && !selectedCycles.some(cycle => cycle.startsOn <= entry.date && entry.date <= cycle.endsOn);

        if (outsideSelectedCycles) {
          removeItem(entry.id);
          return;
        }

        upsertItem(entry.staffId, entry.date, entry);
      },
      remove: removeItem,
    };

    return () => {
      calendarCacheRef.current = null;
    };
  }, [calendarCacheRef, cycles, filters.cycleIds, removeItem, upsertItem]);

  return calendar;
}
