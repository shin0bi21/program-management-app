import { Temporal } from 'temporal-polyfill';
import { intersectDateRanges, type DateRange } from '../../../../utils/dateRange';
import type { CalendarPeriod, CalendarRecord, RowRecords } from '../../types';
import { addDays } from '../../utils/periods';

const DEFAULT_PRELOAD_PERIODS = 42;
const DEFAULT_REFILL_THRESHOLD_PERIODS = 21;
const DEFAULT_REFILL_PERIODS = 21;

export interface DataBufferOptions<TRecord extends CalendarRecord> {
  // Data loading
  load: (range: DateRange, signal: AbortSignal) => Promise<readonly TRecord[]>;
  onData: (records: RowRecords<TRecord>) => void;

  // Record placement
  getRowId: (record: TRecord) => string;
  getRange: (record: TRecord) => DateRange;

  // Period buffering
  targetSize?: number;
  threshold?: number;
  replenishSize?: number;
  maxRetainedPeriods?: number;
}

/** A local edit or delete that older responses must not undo. */
interface RecordOverride<TRecord> {
  revision: number;

  // Edited record; omitted for a delete
  record?: TRecord;

  // Dates a later load must reach to replace the override
  range: DateRange;
}

/**
 * Loads calendar data for the rendered range plus 42 extra periods on each side by default.
 * As scrolling leaves 21 extra periods, fetches another 21 in that direction. Keeps at most
 * 250 periods by default and reapplies pending local edits/deletes after loads.
 * @example Three rendered days initially request 87 days; scrolling right fetches more future days.
 */
export class DataBuffer<TRecord extends CalendarRecord> {
  private readonly load: DataBufferOptions<TRecord>['load'];
  private readonly onData: DataBufferOptions<TRecord>['onData'];
  private readonly getRowId: DataBufferOptions<TRecord>['getRowId'];
  private readonly getRange: DataBufferOptions<TRecord>['getRange'];
  private readonly targetSize: number;
  private readonly threshold: number;
  private readonly replenishSize: number;
  private readonly maxRetainedPeriods: number;
  private readonly overrides = new Map<string, RecordOverride<TRecord>>();
  private readonly controller = new AbortController();
  private mutationRevision = 0;
  private readonly activeLoads = new Set<{ revision: number }>();
  private resetQueue: Promise<void> = Promise.resolve();
  private records: RowRecords<TRecord> = {};
  private renderedStart: string | null = null;
  private renderedEnd: string | null = null;
  private loadedStart: string | null = null;
  private loadedEnd: string | null = null;
  private initialized = false;
  private initializing: Promise<void> | null = null;
  private initialPeriods: readonly CalendarPeriod[] = [];
  private queues: Record<'left' | 'right', Promise<void>> = {
    left: Promise.resolve(),
    right: Promise.resolve(),
  };

  /**
   * Creates a calendar data cache; loading starts with initialize, not construction.
   * Period counts must be finite non-negative integers, with positive replenishSize and retention.
   * Record IDs must be globally unique and stable across loads and edits.
   * @param options.load - Supplies every record overlapping the range; cached records it omits are removed.
   * Receives a lifetime cancellation signal. Rejections propagate to the load caller.
   * @param options.onData - Receives records by row synchronously after merges and mutations,
   * and again after pruning; callbacks must not mutate them or throw.
   * @param options.getRowId - Resource row that shows a record, such as its assigned staff ID.
   * @param options.getRange - Ordered first and last days a record occupies, both included.
   * @param options.targetSize - Extra periods initially loaded on each side (42).
   * @param options.threshold - Remaining extra periods that trigger another load (21).
   * @param options.replenishSize - Extra periods fetched by each normal edge load (21).
   * @param options.maxRetainedPeriods - Memory limit in periods (250); must fit the initial load.
   * @example new DataBuffer({ load, onData, getRowId, getRange }) starts with no requests.
   */
  constructor(options: DataBufferOptions<TRecord>) {
    this.load = options.load;
    this.onData = options.onData;
    this.getRowId = options.getRowId;
    this.getRange = options.getRange;
    this.targetSize = options.targetSize ?? DEFAULT_PRELOAD_PERIODS;
    this.threshold = options.threshold ?? DEFAULT_REFILL_THRESHOLD_PERIODS;
    this.replenishSize = options.replenishSize ?? DEFAULT_REFILL_PERIODS;
    this.maxRetainedPeriods = options.maxRetainedPeriods ?? 250;
  }

  /**
   * Stops this buffer permanently, signalling cancellation and dropping cached records.
   * Reads check cancellation before merging; queued work checks it before starting.
   * Existing callers must handle rejection; no empty snapshot is published.
   * @example Disposing before a response arrives prevents that response from reaching onData.
   */
  dispose() {
    this.controller.abort();
    this.records = {};
    this.overrides.clear();
    this.activeLoads.clear();
    this.initialPeriods = [];
    this.queues = { left: Promise.resolve(), right: Promise.resolve() };
  }

  /**
   * Loads records for renderedPeriods plus the configured extra periods on each side.
   * Reuses a pending initialization; failures reject and allow a later retry.
   * @param renderedPeriods - Chronologically ordered contiguous displayed periods; empty input is a no-op.
   * @returns Completion after loading and pruning, or immediately if initialized or disposed.
   * @example With default options, three rendered days request 87 days in one load.
   */
  initialize(renderedPeriods: readonly CalendarPeriod[]) {
    if (this.controller.signal.aborted || this.initialized || !renderedPeriods.length) return Promise.resolve();
    if (this.initializing) return this.initializing;

    this.initialPeriods = renderedPeriods;
    // Cleanup belongs to the assigned promise, including failures before the loader starts.
    this.initializing = this.runInitialization(renderedPeriods).finally(() => {
      this.initializing = null;
    });

    return this.initializing;
  }

  /**
   * Serializes replacement windows, waiting for existing loads before each replacement; failures reject.
   * Keeps the old snapshot until replacement data arrives.
   * @param renderedPeriods - Chronologically ordered contiguous replacement periods; empty input is a no-op.
   * @example Jumping from August to January replaces the August cache with January's range.
   */
  reset(renderedPeriods: readonly CalendarPeriod[]) {
    if (this.controller.signal.aborted || !renderedPeriods.length) return Promise.resolve();

    this.resetQueue = this.resetQueue.catch(() => undefined).then(async () => {
      if (this.controller.signal.aborted) return;

      if (this.initializing) await this.initializing.catch(() => undefined);
      await Promise.all(Object.values(this.queues).map(queue => queue.catch(() => undefined)));

      if (this.controller.signal.aborted) return;

      this.initialized = false;
      this.renderedStart = null;
      this.renderedEnd = null;
      this.loadedStart = null;
      this.loadedEnd = null;
      this.queues = { left: Promise.resolve(), right: Promise.resolve() };

      await this.initialize(renderedPeriods);
    });

    return this.resetQueue;
  }

  /**
   * Loads more records if scrolling has brought an edge within threshold periods of cached bounds.
   * @param periods - Chronologically ordered new columns at the scrolling edge; empty input is a no-op.
   * @param direction - Which edge changed; same-edge requests run sequentially and failures reject.
   * @example Scrolling right until 21 cached days remain requests another 21 future days by default.
   */
  periodsBuilt(periods: readonly CalendarPeriod[], direction: 'left' | 'right') {
    if (this.controller.signal.aborted || !periods.length) return Promise.resolve();

    if (direction === 'left') this.renderedStart = periods[0].key;
    else this.renderedEnd = periods[periods.length - 1].key;

    const initialization = this.initializing;

    // Virtualization can publish new edges while initialization is still loading.
    this.queues[direction] = this.queues[direction]
      .catch(() => undefined)
      .then(async () => {
        if (this.controller.signal.aborted) return;

        await (initialization ?? this.initialize(this.initialPeriods));
        if (!this.controller.signal.aborted) await this.replenishIfNeeded(direction);
      });

    return this.queues[direction];
  }

  /**
   * Adds or replaces a record immediately and protects it from responses requested before the change.
   * @param record - Updated record with the same ID as any previous version.
   * @example Reassigning task-1 to another staff member removes it from the old row and adds it to the new one.
   */
  upsertRecord(record: TRecord) {
    if (this.controller.signal.aborted) return;

    this.mutationRevision += 1;
    this.overrides.set(record.id, {
      revision: this.mutationRevision,
      record,
      range: this.getRange(record),
    });

    this.placeRecords([record]);
    this.onData(this.records);
  }

  /**
   * Removes a record immediately and protects the deletion from responses requested before it.
   * @param record - Removed record; its dates decide which later load confirms the deletion.
   * @example Removing task-1 during a load keeps task-1 absent when that response arrives.
   */
  removeRecord(record: TRecord) {
    if (this.controller.signal.aborted) return;

    this.mutationRevision += 1;
    this.overrides.set(record.id, {
      revision: this.mutationRevision,
      range: this.getRange(record),
    });

    this.records = filterRecords(this.records, cached => cached.id !== record.id);
    this.onData(this.records);
  }

  /**
   * Loads the initial displayed dates and extra periods before recording cached bounds.
   * Rejects if maxRetainedPeriods cannot fit that range or loading fails.
   * @param renderedPeriods - Nonempty, chronologically ordered contiguous displayed periods.
   * @example Three displayed days plus 42 on each side require a retention limit of at least 87.
   */
  private async runInitialization(renderedPeriods: readonly CalendarPeriod[]) {
    const renderedStart = renderedPeriods[0].key;
    const renderedEnd = renderedPeriods[renderedPeriods.length - 1].key;

    const loadedStart = addDays(renderedStart, -this.targetSize);
    const loadedEnd = addDays(renderedEnd, this.targetSize);
    const initialSize = countDays(loadedStart, loadedEnd) + 1;

    if (this.maxRetainedPeriods < initialSize) {
      throw new RangeError(`maxRetainedPeriods must be at least ${initialSize} for the initial buffer`);
    }

    try {
      await this.loadAndMerge({ start: loadedStart, end: loadedEnd });
      this.controller.signal.throwIfAborted();

      this.renderedStart ??= renderedStart;
      this.renderedEnd ??= renderedEnd;
      this.loadedStart = loadedStart;
      this.loadedEnd = loadedEnd;
      this.initialized = true;
      this.pruneToLoadedRange();
    } catch (error) {
      this.initialized = false;
      throw error;
    }
  }

  /**
   * Fetches another edge range, or recenters the cache after a jump beyond cached dates.
   * @param direction - Edge to extend; requires initialized loaded and rendered bounds.
   * @returns Completion after a successful load and retention pass; load or cancellation failures reject.
   * @example Jumping a year ahead loads around the new edge instead of every intervening day.
   */
  private async replenishIfNeeded(direction: 'left' | 'right') {
    if (!this.loadedStart || !this.loadedEnd || !this.renderedStart || !this.renderedEnd) return;

    if (direction === 'left') {
      const remaining = countDays(this.loadedStart, this.renderedStart);

      if (remaining > this.threshold) return;

      if (remaining < 0) {
        const nextStart = addDays(this.renderedStart, -this.targetSize);
        const nextEnd = addDays(this.renderedStart, this.targetSize);

        await this.loadAndMerge({ start: nextStart, end: nextEnd });
        this.controller.signal.throwIfAborted();

        this.loadedStart = nextStart;
        this.loadedEnd = nextEnd;
        this.pruneToLoadedRange();

        return;
      }

      const previousStart = this.loadedStart;
      const nextStart = addDays(previousStart, -this.replenishSize);

      await this.loadAndMerge({
        start: nextStart,
        end: addDays(previousStart, -1),
      });
      this.controller.signal.throwIfAborted();

      this.loadedStart = nextStart;
      this.trimRetainedData('left');

      return;
    }

    const remaining = countDays(this.renderedEnd, this.loadedEnd);

    if (remaining > this.threshold) return;

    if (remaining < 0) {
      const nextStart = addDays(this.renderedEnd, -this.targetSize);
      const nextEnd = addDays(this.renderedEnd, this.targetSize);

      await this.loadAndMerge({ start: nextStart, end: nextEnd });
      this.controller.signal.throwIfAborted();

      this.loadedStart = nextStart;
      this.loadedEnd = nextEnd;
      this.pruneToLoadedRange();

      return;
    }

    const previousEnd = this.loadedEnd;
    const nextEnd = addDays(previousEnd, this.replenishSize);

    await this.loadAndMerge({
      start: addDays(previousEnd, 1),
      end: nextEnd,
    });
    this.controller.signal.throwIfAborted();

    this.loadedEnd = nextEnd;
    this.trimRetainedData('right');
  }

  /**
   * Fetches one date range and acknowledges covered overrides when no pre-mutation read remains.
   * Deferred overrides win the merge until a later covering load; failed or aborted reads do not merge.
   * @param range - Inclusive dates to request.
   * @example A response for September cannot clear an outstanding edit in June.
   */
  private async loadAndMerge(range: DateRange) {
    const signal = this.controller.signal;
    signal.throwIfAborted();

    const request = { revision: this.mutationRevision };
    this.activeLoads.add(request);

    try {
      const incoming = await this.load(range, signal);
      signal.throwIfAborted();

      // A newer response cannot retire protection while a pre-mutation read can still arrive.
      this.overrides.forEach((override, recordId) => {
        if (override.revision > request.revision) return;

        const hasOlderRead = [...this.activeLoads].some(load => load.revision < override.revision);
        if (hasOlderRead) return;

        const isCovered = intersectDateRanges(override.range, range) !== null;
        if (isCovered) this.overrides.delete(recordId);
      });

      this.mergeData(incoming, range);
    } finally {
      this.activeLoads.delete(request);
    }
  }

  /**
   * Replaces cached records overlapping a fetched range, then reapplies outstanding edits/deletes.
   * @param incoming - Every record overlapping the range; omitted overlapping records are removed.
   * @param range - Inclusive requested range used to identify replaced records.
   * @example An empty response removes previously cached records in that range, not disjoint dates.
   */
  private mergeData(incoming: readonly TRecord[], range: DateRange) {
    this.records = filterRecords(
      this.records,
      record => intersectDateRanges(this.getRange(record), range) === null,
    );
    this.placeRecords(incoming);

    // Overrides not acknowledged by this response must win the merge.
    this.applyOverrides();
    this.onData(this.records);
  }

  /**
   * Restores local edits/deletes that no later covering request has acknowledged.
   * @example A saved two-hour entry wins over a one-hour value from an older response.
   */
  private applyOverrides() {
    if (!this.overrides.size) return;

    this.records = filterRecords(this.records, record => !this.overrides.has(record.id));
    this.placeRecords([...this.overrides.values()].flatMap(override => (override.record ? [override.record] : [])));
  }

  /**
   * Adds records to their resource rows, replacing any cached version with the same ID.
   * @param placed - Records to add; the last one wins when an ID repeats.
   * @example Assigning task-1 to staff-2 moves it out of staff-1's cached records.
   */
  private placeRecords(placed: readonly TRecord[]) {
    const placedById = new Map(placed.map(record => [record.id, record]));
    const placedByRow = new Map<string, TRecord[]>();

    placedById.forEach(record => {
      const rowId = this.getRowId(record);
      const rowRecords = placedByRow.get(rowId);

      if (rowRecords) rowRecords.push(record);
      else placedByRow.set(rowId, [record]);
    });

    const records = filterRecords(this.records, record => !placedById.has(record.id));
    placedByRow.forEach((rowRecords, rowId) => {
      records[rowId] = [...(records[rowId] ?? []), ...rowRecords];
    });

    this.records = records;
  }

  /**
   * Trims the opposite edge after loading would exceed maxRetainedPeriods.
   * @param direction - Newly extended edge to keep while dropping periods from the other side.
   * @example Loading future days past a 100-period limit drops the oldest cached days.
   */
  private trimRetainedData(direction: 'left' | 'right') {
    if (!this.loadedStart || !this.loadedEnd) return;

    const retainedCount = countDays(this.loadedStart, this.loadedEnd) + 1;

    if (retainedCount <= this.maxRetainedPeriods) return;

    if (direction === 'right') {
      this.loadedStart = addDays(this.loadedEnd, -(this.maxRetainedPeriods - 1));
    } else {
      this.loadedEnd = addDays(this.loadedStart, this.maxRetainedPeriods - 1);
    }

    this.pruneToLoadedRange();
  }

  /**
   * Drops records and pending edits/deletes outside the loaded dates, keeping any that overlap them.
   * @example A jump to January removes August records; a July 30–January 5 task stays.
   */
  private pruneToLoadedRange() {
    if (!this.loadedStart || !this.loadedEnd) return;

    const loadedRange = { start: this.loadedStart, end: this.loadedEnd };

    this.overrides.forEach((override, recordId) => {
      const isOutside = intersectDateRanges(override.range, loadedRange) === null;
      if (isOutside) this.overrides.delete(recordId);
    });
    this.records = filterRecords(
      this.records,
      record => intersectDateRanges(this.getRange(record), loadedRange) !== null,
    );
    this.onData(this.records);
  }
}

/** Counts the days between two dates; negative when end is earlier. @example countDays('2026-03-07', '2026-03-09') // 2 */
function countDays(start: string, end: string) {
  return Temporal.PlainDate.from(start).until(end).days;
}

/**
 * Keeps matching records in every row; rows that lose nothing keep the same array.
 * @example Dropping task-1 from staff-1 leaves staff-2's array reference unchanged.
 */
function filterRecords<TRecord>(records: RowRecords<TRecord>, keep: (record: TRecord) => boolean) {
  const filtered: RowRecords<TRecord> = {};

  for (const [rowId, rowRecords = []] of Object.entries(records)) {
    const kept = rowRecords.filter(keep);
    filtered[rowId] = kept.length === rowRecords.length ? rowRecords : kept;
  }

  return filtered;
}
