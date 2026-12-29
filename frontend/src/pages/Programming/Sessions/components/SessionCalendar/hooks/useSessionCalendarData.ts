import { useCallback, useEffect } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import type useSessionActions from '../../../hooks/actions/useSessionActions';
import { getSessionsCalendarData } from '../api/sessionCalendar.api';

/**
 * Loads complete sessions into the calendar range buffer and binds mutation cache callbacks.
 * @param filters - Applied page filters, also used to exclude saves outside selected cycles.
 * @param dateRange - Date bounds derived from cycles.
 * @param cycles - Cycle dates used to place saved sessions in the filtered calendar.
 * @param calendarCacheRef - Actions-owned ref populated while this calendar is mounted.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @param revision - Increments when a mutation forces a fresh calendar buffer reload.
 * @example const calendar = useSessionCalendarData(filters, dateRange, cycles, calendarCacheRef)
 */
export default function useSessionCalendarData(
  filters: SessionFilters,
  dateRange: DateRange | null | undefined,
  cycles: readonly CycleReference[],
  calendarCacheRef: ReturnType<typeof useSessionActions>['calendarCacheRef'],
  ready = true,
  revision = 0,
) {
  const loadRange = useCallback(async (range: DateRange, signal: AbortSignal) => {
    if (!dateRange) return [];

    return getSessionsCalendarData({ filters, dateRange }, range, { signal });
  }, [filters, dateRange]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: session => session.programId,
    getRange: getSessionRange,
    enabled: ready && Boolean(dateRange),
    rangeKey: dateRange ? `${dateRange.start}:${dateRange.end}` : '',
    resetKey: JSON.stringify([filters, revision]),
    errorMessage: 'Unable to load sessions calendar data',
  });
  const { upsertRecord, removeRecord } = calendar;

  useEffect(() => {
    const selectedCycles = cycles.filter(cycle => filters.cycleIds.includes(cycle.id));
    calendarCacheRef.current = {
      upsert: session => {
        const outsideSelectedCycles = filters.cycleIds.length > 0
          && !selectedCycles.some(cycle => cycle.startsOn <= session.date && session.date <= cycle.endsOn);

        if (outsideSelectedCycles) {
          removeRecord(session);
          return;
        }

        upsertRecord(session);
      },
      remove: removeRecord,
    };

    return () => {
      calendarCacheRef.current = null;
    };
  }, [calendarCacheRef, cycles, filters.cycleIds, removeRecord, upsertRecord]);

  return calendar;
}

/**
 * Places a single-day session directly on its saved business date.
 * @param session - Canonical session with a validated date.
 * @example getSessionRange(session) // { start: session.date, end: session.date }
 */
export function getSessionRange(session: Session) {
  return { start: session.date, end: session.date };
}
