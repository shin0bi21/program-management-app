import { useCallback } from 'react';
import { useDataBuffer } from '../../../../../../common/components/TimelineCalendar/hooks/useDataBuffer/useDataBuffer';
import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { getSessionCalendarData } from '../api/sessionCalendar.api';

/**
 * Loads complete sessions into the calendar range buffer.
 * A saved session dated outside the selected cycles leaves the calendar.
 * @param filters - Applied page filters for range requests.
 * @param dateRange - Cycle-derived date bounds gating initial loading and buffer resets.
 * @param cycles - Cycle dates used to place saved sessions in the filtered calendar.
 * @param ready - Whether page preferences and reference lookups have settled (defaults to true).
 * @param revision - Increments to force a fresh calendar buffer reload.
 * @example const calendar = useSessionCalendarData(filters, dateRange, cycles)
 */
export default function useSessionCalendarData(
  filters: SessionFilters,
  dateRange: DateRange | undefined,
  cycles: readonly CycleReference[],
  ready = true,
  revision = 0,
) {
  const loadRange = useCallback((range: DateRange, signal: AbortSignal) => (
    getSessionCalendarData(filters, range, { signal })
  ), [filters]);

  const calendar = useDataBuffer({
    load: loadRange,
    getRowId: session => session.programId,
    getRange: getSessionRange,
    ready,
    dateRange,
    resetKey: JSON.stringify([filters, revision]),
    errorMessage: 'Unable to load sessions calendar data',
  });
  const { upsertRecord, removeRecord } = calendar;

  const upsertSession = useCallback((session: Session) => {
    const inSelectedCycles = filters.cycleIds.length === 0 || cycles.some(cycle => (
      filters.cycleIds.includes(cycle.id) && cycle.startsOn <= session.date && session.date <= cycle.endsOn
    ));

    if (inSelectedCycles) upsertRecord(session);
    else removeRecord(session);
  }, [cycles, filters.cycleIds, removeRecord, upsertRecord]);

  return { ...calendar, upsertRecord: upsertSession };
}

/**
 * Places a single-day session directly on its saved business date.
 * @param session - Canonical session with a validated date.
 * @example getSessionRange(session) // { start: session.date, end: session.date }
 */
export function getSessionRange(session: Session) {
  return { start: session.date, end: session.date };
}
