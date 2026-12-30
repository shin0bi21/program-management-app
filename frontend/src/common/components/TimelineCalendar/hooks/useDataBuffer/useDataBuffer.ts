import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../../../http/errors';
import { DataBuffer, type DataBufferOptions } from './DataBuffer';
import type { DateRange } from '../../../../utils/dateRange';
import type { CalendarPeriod, CalendarRecord, RowRecords } from '../../types';

type BufferLoadKey = 'initial' | 'left' | 'right' | 'reset';

interface UseDataBufferOptions<TRecord extends CalendarRecord>
  extends Pick<DataBufferOptions<TRecord>, 'load' | 'getRowId' | 'getRange'> {
  errorMessage?: string;
  ready?: boolean;
  dateRange: DateRange | undefined;
  resetKey?: string;
}

/**
 * Supplies calendar records for the rendered range, initially loading 42 extra periods
 * on each side. Loads 21 more when the remaining margin falls to 21 periods.
 * Call initialize with ordered, contiguous rendered periods. Loading callbacks return
 * immediately; failures become error/retry state, and unmount aborts pending loads.
 * @param options.load - Latest committed loader for every record overlapping an
 * inclusive range; record IDs are globally unique, and cached records it omits are removed from that range.
 * Forward its signal to the request.
 * @param options.getRowId - Resource row that shows a record, such as its assigned staff ID.
 * @param options.getRange - Ordered first and last days a record occupies, both included.
 * @param options.errorMessage - Fallback when a failure supplies no message.
 * @param options.ready - Whether the inputs to load have settled; the calendar shows as loading until then.
 * @param options.dateRange - The calendar's date bounds; changing them waits for fresh periods. Without them
 * nothing is requested, so a ready calendar is not loading.
 * Until ready with dates, initialize is undefined, so the calendar reports the days it shows at that point.
 * @param options.resetKey - Changing this value within the same date bounds clears data and reloads the window.
 * The buffer keeps at most 250 days, so the rendered range plus its 84 extra days must fit.
 * @returns Immutable records by row,
 * the first outstanding failure message (or null), and loading/retry/update/delete callbacks.
 * @example A 10-day rendered range initially requests 94 days of data.
 */
export function useDataBuffer<TRecord extends CalendarRecord>({
  load,
  getRowId,
  getRange,
  errorMessage = 'Unable to load calendar data',
  ready = true,
  dateRange,
  resetKey,
}: UseDataBufferOptions<TRecord>) {
  const enabled = ready && Boolean(dateRange);
  const rangeKey = dateRange ? `${dateRange.start}:${dateRange.end}` : '';

  // 1. State and refs.
  const [records, setRecords] = useState<RowRecords<TRecord>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const bufferRef = useRef<DataBuffer<TRecord> | undefined>(undefined);
  const activeRef = useRef(true);
  const enabledRef = useRef(enabled);
  const previousRangeKeyRef = useRef(rangeKey);
  const previousResetKeyRef = useRef(resetKey);
  const initialPeriodsRef = useRef<readonly CalendarPeriod[]>([]);
  const windowRevisionRef = useRef(0);
  const loadRevisionsRef = useRef(new Map<BufferLoadKey, number>());
  const failuresRef = useRef(new Map<BufferLoadKey, {
    loadPeriods: () => Promise<void>;
    message: string;
  }>());

  const latestRef = useRef({ load, getRowId, getRange, errorMessage });

  // 2. Sync committed callbacks and fallback error text.
  /**
   * Makes future buffer calls use callbacks and fallback text from the committed render.
   * @example After a filter change commits, the next reset uses the new loader.
   */
  useLayoutEffect(function updateCallbacks() {
    latestRef.current = { load, getRowId, getRange, errorMessage };
  }, [load, getRowId, getRange, errorMessage]);

  // 3. Buffer creation and request execution.
  /**
   * Creates the calendar's data cache on first use, then reuses it until lifecycle cleanup.
   * @returns The live buffer using committed callbacks.
   * @example The first initialize call creates a buffer; later edge loads reuse it.
   */
  const getBuffer = useCallback(() => {
    if (!bufferRef.current) {
      bufferRef.current = new DataBuffer({
        load: (range, signal) => latestRef.current.load(range, signal),
        onData: setRecords,
        getRowId: record => latestRef.current.getRowId(record),
        getRange: record => latestRef.current.getRange(record),
      });
    }

    return bufferRef.current;
  }, []);

  /**
   * Runs a load and records its failure unless its error state was superseded or the calendar closed.
   * @param key - Independent failure/retry slot for initialization, an edge, or reset.
   * @param loadPeriods - Operation to run now and retain for retry if it fails.
   * @returns Completion after handling any operation rejection; only current loads update error state.
   * @example A successful right-edge load does not hide an outstanding left-edge failure.
   */
  const loadBuffer = useCallback(async function loadBuffer(
    key: BufferLoadKey,
    loadPeriods: () => Promise<void>,
  ) {
    if (!activeRef.current) return;

    const windowRevision = windowRevisionRef.current;
    const revision = (loadRevisionsRef.current.get(key) ?? 0) + 1;
    const previousFailure = failuresRef.current.get(key);

    loadRevisionsRef.current.set(key, revision);
    if (previousFailure) failuresRef.current.set(key, { ...previousFailure, loadPeriods });

    let failureMessage: string | null = null;
    try {
      await loadPeriods();
    } catch (cause: unknown) {
      failureMessage = getErrorMessage(cause, latestRef.current.errorMessage);
    }

    // Reset, unmount, or a newer load can make this completion obsolete.
    const windowChanged = windowRevision !== windowRevisionRef.current;
    const loadWasReplaced = loadRevisionsRef.current.get(key) !== revision;
    if (windowChanged || loadWasReplaced) return;

    if (failureMessage !== null) {
      failuresRef.current.set(key, { loadPeriods, message: failureMessage });
    } else {
      failuresRef.current.delete(key);

      // A successful edge load also confirms its prerequisite window initialization recovered.
      if (key === 'left' || key === 'right') {
        failuresRef.current.delete('initial');
        failuresRef.current.delete('reset');
      }
    }

    let firstFailureMessage: string | null = null;
    for (const failure of failuresRef.current.values()) {
      firstFailureMessage = failure.message;
      break;
    }
    setError(firstFailureMessage);
    setLoading(false);
  }, []);

  /**
   * Starts loading around the calendar's first rendered dates, reusing an already pending initial load.
   * @param periods - Ordered contiguous rendered periods; empty input performs no load.
   * @example Replaying mount effects restarts an interrupted initialization of these periods.
   */
  const initialize = useCallback((periods: readonly CalendarPeriod[]) => {
    initialPeriodsRef.current = periods;
    void loadBuffer('initial', () => getBuffer().initialize(periods));
  }, [getBuffer, loadBuffer]);

  // 4. Buffer lifecycle (gating, range resets, filter resets, cleanup).
  /**
   * Keeps one active buffer per effect lifetime, resets cleanly on rangeKey/resetKey changes,
   * and restarts remembered initialization only when the active range has not changed.
   * @returns Cleanup that invalidates error completions, aborts loads, and discards the buffer.
   * @example StrictMode cleanup aborts the first load; effect replay starts a fresh buffer.
   */
  useLayoutEffect(function manageBufferLifecycle() {
    const failures = failuresRef.current;
    const loadRevisions = loadRevisionsRef.current;
    const rangeChanged = previousRangeKeyRef.current !== rangeKey;
    const resetChanged = previousResetKeyRef.current !== resetKey;
    previousRangeKeyRef.current = rangeKey;
    previousResetKeyRef.current = resetKey;

    activeRef.current = true;
    enabledRef.current = enabled;

    if (!enabled) {
      initialPeriodsRef.current = [];
    } else if (rangeChanged || resetChanged) {
      setRecords({});
      setError(null);
      setLoading(true);
      if (rangeChanged) initialPeriodsRef.current = [];
      else if (initialPeriodsRef.current.length) initialize(initialPeriodsRef.current);
    } else if (initialPeriodsRef.current.length) {
      // StrictMode replays effects without repeating the child's initial-period notification.
      initialize(initialPeriodsRef.current);
    }

    return () => {
      activeRef.current = false;
      windowRevisionRef.current += 1;

      failures.clear();
      loadRevisions.clear();

      bufferRef.current?.dispose();
      bufferRef.current = undefined;
    };
  }, [enabled, initialize, rangeKey, resetKey]);

  // 5. Calendar scroll, navigation, and retry handlers.
  /**
   * Loads more calendar records as scrolling exposes new dates on either side.
   * @param periods - Ordered contiguous new periods at the indicated edge; empty input is ignored.
   * @param direction - Edge whose rendered boundary changed.
   * @example Scrolling right near the last loaded date fetches more future records.
   */
  const onPeriodsBuilt = useCallback((periods: readonly CalendarPeriod[], direction: 'left' | 'right') => {
    if (!periods.length || !enabledRef.current) return;

    void loadBuffer(direction, () => getBuffer().periodsBuilt(periods, direction));
  }, [getBuffer, loadBuffer]);

  /**
   * Starts loading around a new displayed range and discards earlier range failure state.
   * Existing data remains visible until replacement loading publishes a snapshot.
   * @param periods - Ordered contiguous replacement window; empty input is ignored.
   * @example Jumping to a distant date discards previous edge failures before loading its window.
   */
  const reset = useCallback((periods: readonly CalendarPeriod[]) => {
    if (!periods.length || !enabledRef.current) return;

    initialPeriodsRef.current = periods;
    windowRevisionRef.current += 1;
    failuresRef.current.clear();
    loadRevisionsRef.current.clear();

    setError(null);
    void loadBuffer('reset', () => getBuffer().reset(periods));
  }, [getBuffer, loadBuffer]);

  /**
   * Retries every failed range load, including failures on both sides of the calendar.
   * Starts each retained operation without awaiting it; error clears as failures recover.
   * @example Failed left and right loads are both retried by one page Retry action.
   */
  const retry = useCallback(() => {
    for (const [key, failure] of failuresRef.current) {
      void loadBuffer(key, failure.loadPeriods);
    }
  }, [loadBuffer]);

  // 6. Mutation reconciliation.
  /**
   * Adds or replaces a saved record immediately, protecting it from pending range reads.
   * @param record - Complete saved backend record with the same stable ID as any previous version.
   * @example Reassigning task-1 moves it to its new row while a previous range read is pending.
   */
  const upsertRecord = useCallback((record: TRecord) => {
    if (!activeRef.current) return;

    getBuffer().upsertRecord(record);
  }, [getBuffer]);

  /**
   * Removes a deleted record immediately, protecting the deletion from pending range reads.
   * @param record - Confirmed deleted record.
   * @example A late response containing deleted task-1 cannot restore it to the calendar.
   */
  const removeRecord = useCallback((record: TRecord) => {
    if (!activeRef.current) return;

    getBuffer().removeRecord(record);
  }, [getBuffer]);

  return {
    records,
    loading: !ready || (Boolean(dateRange) && loading),
    error,
    initialize: enabled ? initialize : undefined,
    onPeriodsBuilt,
    reset,
    retry,
    upsertRecord,
    removeRecord,
  };
}
