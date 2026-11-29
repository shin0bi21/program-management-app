import { useCallback, useEffect, type MutableRefObject } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { PeriodRange } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/DataBuffer';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import type { SessionCalendarCache, SessionFilters } from '../../../types';
import { getSessionsCalendarData } from '../api/sessionCalendar.api';

/** Returns a session's stable calendar key. @example getSessionId(session) // session.id */
export function getSessionId(session: Pick<Session, 'id'>): string {
  return session.id;
}

/**
 * Places a single-day session directly on its saved business date.
 * @param session - Canonical session with a validated date.
 * @example getSessionRange(session) // { start: session.date, end: session.date }
 */
export function getSessionRange(session: Session): DateRange {
  return { start: session.date, end: session.date };
}

/**
 * Loads complete sessions into the calendar range buffer and binds mutation cache callbacks.
 * @param filters - Applied page filters, also used to exclude saves outside selected cycles.
 * @param dateRange - Date bounds derived from cycles.
 * @param calendarCacheRef - Cache adapter ref populated while this calendar is mounted.
 * @example const calendar = useSessionCalendarData(filters, dateRange, calendarCacheRef)
 */
export default function useSessionCalendarData(
  filters: SessionFilters,
  dateRange: DateRange | undefined,
  calendarCacheRef: MutableRefObject<SessionCalendarCache>,
): ReturnType<typeof useDataBuffer<Session>> {
  const { cycleIds } = filters;

  const loadRange = useCallback(async ({ start, end }: PeriodRange, signal: AbortSignal) => {
    const sessions = await getSessionsCalendarData(
      { filters, dateRange },
      { start: start.key, end: end.key },
      { signal },
    );

    signal.throwIfAborted();
    const data: Record<string, Record<string, Session[]>> = {};
    for (const session of sessions) {
      data[session.programId] ??= {};
      data[session.programId][start.key] ??= [];
      data[session.programId][start.key].push(session);
    }

    return data;
  }, [filters, dateRange]);

  const calendar = useDataBuffer({
    load: loadRange,
    getItemId: getSessionId,
    getItemRange: getSessionRange,
    errorMessage: 'Unable to load sessions calendar data',
  });
  const { upsertItem, removeItem } = calendar;

  useEffect(() => {
    calendarCacheRef.current = {
      upsert: session => {
        const outsideSelectedCycles = cycleIds.length > 0 && !cycleIds.includes(session.cycleId);

        if (outsideSelectedCycles) {
          removeItem(session.id);
          return;
        }

        upsertItem(session.programId, session.date, session);
      },
      remove: removeItem,
    };

    return () => {
      calendarCacheRef.current = {
        upsert: () => undefined,
        remove: () => undefined,
      };
    };
  }, [calendarCacheRef, cycleIds, removeItem, upsertItem]);

  return calendar;
}
