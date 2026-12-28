// @vitest-environment node
// This suite owns buffered loading, pruning, range retention, and optimistic reconciliation.
import { describe, expect, it, vi } from 'vitest';
import { addDays, buildInitialDayPeriods } from '../../utils/periods';
import { DataBuffer, type DataBufferOptions } from './DataBuffer';

interface TestRecord {
  id: string;
  rowId: string;
  start: string;
  end: string;
  version: number;
}

type Load = DataBufferOptions<TestRecord>['load'];
type OnData = DataBufferOptions<TestRecord>['onData'];

describe('DataBuffer', () => {
  it('discards a late response and queued reads when disposed', async () => {
    let resolveLoad!: (records: TestRecord[]) => void;
    const load = vi.fn<Load>(() => new Promise(resolve => { resolveLoad = resolve; }));
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData });
    const pending = buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    const queued = buffer.periodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right');

    buffer.dispose();
    resolveLoad([makeRecord({ id: 'obsolete' })]);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await queued;
    buffer.upsertRecord(makeRecord({ id: 'late-mutation' }));

    expect(load.mock.calls[0][1].aborted).toBe(true);
    expect(load).toHaveBeenCalledOnce();
    expect(onData).not.toHaveBeenCalled();
  });

  it('uses a six-week day runway on initialization', async () => {
    const load = vi.fn<Load>().mockResolvedValue([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const buffer = makeBuffer({ load });

    await buffer.initialize(periods);

    expect(load).toHaveBeenCalledWith({ start: '2026-06-27', end: '2026-09-21' }, expect.any(AbortSignal));
  });

  it.each(['initialize', 'reset'] as const)('recovers through %s after rejecting an oversized initial window', async recovery => {
    const recovered = makeRecord({ id: 'recovered' });
    const load = vi.fn<Load>().mockResolvedValue([recovered]);
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData, maxRetainedPeriods: 86 });

    try {
      await expect(buffer.initialize(buildInitialDayPeriods('2026-08-09', 3)))
        .rejects.toThrow('maxRetainedPeriods must be at least 87');
      expect(load).not.toHaveBeenCalled();

      await buffer[recovery](buildInitialDayPeriods('2026-08-09', 1));

      expect(load).toHaveBeenCalledExactlyOnceWith({ start: '2026-06-28', end: '2026-09-20' }, expect.any(AbortSignal));
      expect(onData).toHaveBeenLastCalledWith({ staff: [recovered] });
    } finally {
      buffer.dispose();
    }
  });

  it('replenishes three weeks when the right runway reaches three weeks', async () => {
    const load = vi.fn<Load>().mockResolvedValue([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const buffer = makeBuffer({ load });
    await buffer.initialize(periods);
    load.mockClear();

    const built = buildInitialDayPeriods('2026-08-31', 1);
    await buffer.periodsBuilt(built, 'right');

    expect(load).toHaveBeenCalledWith({ start: '2026-09-22', end: '2026-10-12' }, expect.any(AbortSignal));
  });

  it('serializes and deduplicates directional replenishment ranges', async () => {
    const load = vi.fn<Load>().mockResolvedValue([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const buffer = makeBuffer({ load });
    await buffer.initialize(periods);
    load.mockClear();

    const built = buildInitialDayPeriods('2026-08-31', 1);
    await Promise.all([buffer.periodsBuilt(built, 'right'), buffer.periodsBuilt(built, 'right')]);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('waits for the initial range before replenishing periods built during initialization', async () => {
    let resolveInitial!: (records: TestRecord[]) => void;
    const load = vi.fn<Load>()
      .mockImplementationOnce(() => new Promise(resolve => { resolveInitial = resolve; }))
      .mockResolvedValue([]);
    const buffer = makeBuffer({ load, targetSize: 2, threshold: 0 });
    const initializing = buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    const replenishing = buffer.periodsBuilt(buildInitialDayPeriods('2026-08-12', 1), 'right');

    resolveInitial([]);
    await Promise.all([initializing, replenishing]);

    expect(load).toHaveBeenNthCalledWith(2, { start: '2026-08-10', end: '2026-08-14' }, expect.any(AbortSignal));
  });

  it('propagates a pending initialization failure and retries initialization on the next edge load', async () => {
    let rejectInitial!: (error: Error) => void;
    const load = vi.fn<Load>()
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectInitial = reject; }))
      .mockResolvedValue([]);
    const buffer = makeBuffer({ load, targetSize: 2, threshold: 0 });
    const periods = buildInitialDayPeriods('2026-08-12', 1);
    const initializing = buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    const replenishing = buffer.periodsBuilt(periods, 'right');
    const results = Promise.allSettled([initializing, replenishing]);

    rejectInitial(new Error('offline'));

    expect(await results).toEqual([
      expect.objectContaining({ status: 'rejected' }),
      expect.objectContaining({ status: 'rejected' }),
    ]);
    await buffer.periodsBuilt(periods, 'right');
    expect(load.mock.calls.map(([range]) => range.start)).toEqual(['2026-08-07', '2026-08-07', '2026-08-10']);
  });

  it('removes omitted overlapping records while retaining disjoint records during an adjacent load', async () => {
    const disjoint = makeRecord({ id: 'outside', start: '2026-08-08', end: '2026-08-09' });
    const deleted = makeRecord({ id: 'deleted', start: '2026-08-08', end: '2026-08-13' });
    const moved = makeRecord({ id: 'moved', start: '2026-08-08', end: '2026-08-13' });
    const updated = { ...moved, rowId: 'other', start: '2026-08-12' };
    const untouched = makeRecord({ id: 'untouched', rowId: 'untouched', start: '2026-08-08' });
    const onData = vi.fn<OnData>();
    const load = vi.fn<Load>()
      .mockResolvedValueOnce([disjoint, deleted, moved, untouched])
      .mockResolvedValueOnce([updated]);
    const buffer = makeBuffer({ load, onData, targetSize: 2, threshold: 0, replenishSize: 2 });
    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    const untouchedRow = onData.mock.lastCall?.[0].untouched;

    await buffer.periodsBuilt(buildInitialDayPeriods('2026-08-11', 1), 'right');

    expect(onData).toHaveBeenLastCalledWith({ staff: [disjoint], other: [updated], untouched: [untouched] });
    expect(onData.mock.lastCall?.[0].staff?.[0]).toBe(disjoint);
    expect(onData.mock.lastCall?.[0].untouched).toBe(untouchedRow);
  });

  it('preserves newer local edits and deletes when a reset response omits them', async () => {
    const deleted = makeRecord({ id: 'deleted', start: '2026-08-07', end: '2026-08-13' });
    const local = makeRecord({ id: 'local', start: '2026-08-08', end: '2026-08-14' });
    let resolveReset!: (records: TestRecord[]) => void;
    const onData = vi.fn<OnData>();
    const load = vi.fn<Load>().mockResolvedValueOnce([deleted])
      .mockImplementationOnce(() => new Promise(resolve => { resolveReset = resolve; }));
    const buffer = makeBuffer({ load, onData, targetSize: 2 });
    const periods = buildInitialDayPeriods('2026-08-09', 1);
    await buffer.initialize(periods);
    const resetting = buffer.reset(periods);
    await vi.waitFor(() => expect(resolveReset).toBeTypeOf('function'));

    buffer.removeRecord(deleted);
    buffer.upsertRecord(local);
    resolveReset([]);
    await resetting;

    expect(onData).toHaveBeenLastCalledWith({ staff: [local] });
  });

  it('clears omitted records when resetting an overlapping range with an empty response', async () => {
    const onData = vi.fn<OnData>();
    const load = vi.fn<Load>().mockResolvedValueOnce([makeRecord({ id: 'deleted' })]).mockResolvedValueOnce([]);
    const buffer = makeBuffer({ load, onData });
    const periods = buildInitialDayPeriods('2026-08-09', 1);
    await buffer.initialize(periods);

    await buffer.reset(periods);

    expect(onData).toHaveBeenLastCalledWith({ staff: [] });
  });

  it('recenters its runway when virtualization jumps beyond the loaded range', async () => {
    const load = vi.fn<Load>().mockResolvedValue([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const buffer = makeBuffer({ load });
    await buffer.initialize(periods);
    load.mockClear();

    await buffer.periodsBuilt(buildInitialDayPeriods('2027-08-09', 1), 'right');

    expect(load).toHaveBeenCalledWith({ start: '2027-06-28', end: '2027-09-20' }, expect.any(AbortSignal));
  });

  it('retries initialization and does not commit a failed loaded range', async () => {
    const load = vi.fn<Load>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const buffer = makeBuffer({ load });

    await expect(buffer.initialize(periods)).rejects.toThrow('offline');
    await expect(buffer.initialize(periods)).resolves.toBeUndefined();

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('reinitializes its loaded runway when the rendered window resets', async () => {
    const onData = vi.fn<OnData>();
    const load = vi.fn<Load>().mockResolvedValueOnce([makeRecord({ id: 'old-entry' })]).mockResolvedValue([]);
    const buffer = makeBuffer({ load, onData });
    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 3));

    await buffer.reset(buildInitialDayPeriods('2027-01-10', 3));

    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith({ start: '2026-11-28', end: '2027-02-22' }, expect.any(AbortSignal));
    expect(onData).toHaveBeenLastCalledWith({ staff: [] });
  });

  it('loads and displays the latest window when resets are requested concurrently', async () => {
    const latestRecord = makeRecord({ id: 'latest', start: '2027-01-10' });
    let resolveEarlier: ((records: TestRecord[]) => void) | undefined;
    const load = vi.fn<Load>(({ start }) => {
      if (start === '2026-08-07') return new Promise(resolve => { resolveEarlier = resolve; });
      return Promise.resolve(start === '2027-01-08' ? [latestRecord] : []);
    });
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData, targetSize: 2 });
    await buffer.initialize(buildInitialDayPeriods('2026-06-09', 1));

    const earlier = buffer.reset(buildInitialDayPeriods('2026-08-09', 1));
    const latest = buffer.reset(buildInitialDayPeriods('2027-01-10', 1));
    const settled = Promise.allSettled([earlier, latest]);

    try {
      await vi.waitFor(() => expect(load.mock.calls.length).toBeGreaterThan(1));
      resolveEarlier?.([makeRecord({ id: 'earlier' })]);
      const results = await settled;

      expect(results[1]).toEqual({ status: 'fulfilled', value: undefined });
      expect(load).toHaveBeenCalledWith({ start: '2027-01-08', end: '2027-01-12' }, expect.any(AbortSignal));
      expect(onData).toHaveBeenLastCalledWith({ staff: [latestRecord] });
    } finally {
      buffer.dispose();
      resolveEarlier?.([]);
      await settled;
    }
  });

  it('evicts data beyond a configurable retained-period limit', async () => {
    const load = vi.fn<Load>(async ({ start, end }) => {
      const records: TestRecord[] = [];
      for (let day = start; day <= end; day = addDays(day, 1)) {
        records.push(makeRecord({ id: day, start: day }));
      }
      return records;
    });
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData, maxRetainedPeriods: 100 });
    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 3));

    await buffer.periodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right');

    const retainedDays = onData.mock.lastCall![0].staff!.map(record => record.start);
    expect(retainedDays).toHaveLength(100);
    expect(retainedDays[0]).toBe('2026-07-05');
    expect(retainedDays[99]).toBe('2026-10-12');
  });

  it('keeps a saved record over an older response until a later load replaces it', async () => {
    const saved = makeRecord({ version: 2 });
    let resolveLoad!: (records: TestRecord[]) => void;
    const load = vi.fn<Load>(() => new Promise(resolve => { resolveLoad = resolve; }));
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData });
    const initializing = buffer.initialize(buildInitialDayPeriods('2026-08-09', 3));
    buffer.upsertRecord(saved);
    resolveLoad([{ ...saved, version: 1 }]);
    await initializing;

    expect(onData).toHaveBeenLastCalledWith({ staff: [saved] });

    load.mockResolvedValue([{ ...saved, version: 3 }]);
    await buffer.reset(buildInitialDayPeriods('2026-08-09', 3));
    expect(onData).toHaveBeenLastCalledWith({ staff: [{ ...saved, version: 3 }] });
  });

  it('keeps records overlapping the retained window when trimming drops their first day', async () => {
    const overlapping = makeRecord({ id: 'overlapping', start: '2026-08-01', end: '2026-08-10' });
    const outside = makeRecord({ id: 'outside', start: '2026-08-07', end: '2026-08-08' });
    const load = vi.fn<Load>().mockResolvedValueOnce([overlapping, outside]).mockResolvedValue([]);
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({
      load, onData, targetSize: 2, threshold: 0, replenishSize: 2, maxRetainedPeriods: 5,
    });

    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    await buffer.periodsBuilt(buildInitialDayPeriods('2026-08-11', 1), 'right');

    expect(onData).toHaveBeenLastCalledWith({ staff: [overlapping] });
  });

  it('keeps a record in its new row when an older response still has the old row', async () => {
    const stale = makeRecord({ start: '2026-08-01', end: '2026-08-10' });
    const saved = { ...stale, rowId: 'other', version: 2 };
    let resolveLoad!: (records: TestRecord[]) => void;
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({
      load: () => new Promise(resolve => { resolveLoad = resolve; }),
      onData,
      targetSize: 2,
      maxRetainedPeriods: 5,
    });
    const initializing = buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    buffer.upsertRecord(saved);
    resolveLoad([stale]);
    await initializing;

    expect(onData).toHaveBeenLastCalledWith({ staff: [], other: [saved] });

    buffer.removeRecord(saved);
    expect(onData).toHaveBeenLastCalledWith({ staff: [], other: [] });
  });

  it('keeps a record deleted when an older request resolves afterwards', async () => {
    const record = makeRecord({ start: '2026-08-01', end: '2026-08-10' });
    let resolveLoad!: (records: TestRecord[]) => void;
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({
      load: () => new Promise(resolve => { resolveLoad = resolve; }),
      onData,
    });
    buffer.upsertRecord(record);
    const initializing = buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    buffer.removeRecord(record);
    resolveLoad([record]);
    await initializing;

    expect(onData).toHaveBeenLastCalledWith({ staff: [] });
  });

  it('does not clear an override when a newer disjoint range finishes first', async () => {
    const saved = makeRecord({ start: '2026-06-20', version: 2 });
    let resolveLeft!: (records: TestRecord[]) => void;
    let resolveRight!: (records: TestRecord[]) => void;
    const load = vi.fn<Load>()
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise(resolve => { resolveLeft = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveRight = resolve; }));
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData });
    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 3));

    const leftLoad = buffer.periodsBuilt(buildInitialDayPeriods('2026-07-18', 1), 'left');
    await vi.waitFor(() => expect(resolveLeft).toBeTypeOf('function'));
    buffer.upsertRecord(saved);
    const rightLoad = buffer.periodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right');
    await vi.waitFor(() => expect(resolveRight).toBeTypeOf('function'));
    resolveRight([]);
    await rightLoad;
    resolveLeft([{ ...saved, version: 1 }]);
    await leftLoad;

    expect(onData).toHaveBeenLastCalledWith({ staff: [saved] });
  });

  it('keeps a ranged deletion after a newer opposite-edge load finishes before an older response', async () => {
    const record = makeRecord({ id: 'deleted', start: '2026-08-01', end: '2026-08-20' });
    let resolveLeft: ((records: TestRecord[]) => void) | undefined;
    let resolveRight: ((records: TestRecord[]) => void) | undefined;
    const load = vi.fn<Load>()
      .mockResolvedValueOnce([record])
      .mockImplementationOnce(() => new Promise(resolve => { resolveLeft = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveRight = resolve; }));
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load, onData, targetSize: 2, threshold: 0, replenishSize: 2 });
    await buffer.initialize(buildInitialDayPeriods('2026-08-09', 1));
    const pending: Promise<void>[] = [];

    try {
      const left = buffer.periodsBuilt(buildInitialDayPeriods('2026-08-07', 1), 'left');
      pending.push(left);
      await vi.waitFor(() => expect(load).toHaveBeenCalledWith({ start: '2026-08-05', end: '2026-08-06' }, expect.any(AbortSignal)));

      buffer.removeRecord(record);
      const right = buffer.periodsBuilt(buildInitialDayPeriods('2026-08-11', 1), 'right');
      pending.push(right);
      await vi.waitFor(() => expect(load).toHaveBeenCalledWith({ start: '2026-08-12', end: '2026-08-13' }, expect.any(AbortSignal)));

      resolveRight?.([]);
      await right;
      resolveLeft?.([record]);
      await left;

      expect(onData).toHaveBeenLastCalledWith({ staff: [] });
    } finally {
      buffer.dispose();
      resolveLeft?.([]);
      resolveRight?.([]);
      await Promise.allSettled(pending);
    }
  });

  it('keeps other rows\' references when a record is saved', () => {
    const onData = vi.fn<OnData>();
    const buffer = makeBuffer({ load: vi.fn<Load>().mockResolvedValue([]), onData });
    buffer.upsertRecord(makeRecord({ id: 'other-entry', rowId: 'untouched' }));
    const untouchedRow = onData.mock.lastCall![0].untouched;

    buffer.upsertRecord(makeRecord({ rowId: 'changed' }));

    expect(onData.mock.lastCall![0].untouched).toBe(untouchedRow);
  });
});

/** Builds a one-day record in the staff row. @example makeRecord({ start: '2026-08-10' }) // ends the same day */
function makeRecord(overrides: Partial<TestRecord> = {}): TestRecord {
  const start = overrides.start ?? '2026-08-09';

  return { id: 'entry-1', rowId: 'staff', start, end: start, version: 1, ...overrides };
}

/** Builds a buffer that places records by their own row and dates. @example makeBuffer({ load, onData }) */
function makeBuffer(options: Pick<DataBufferOptions<TestRecord>, 'load'> & Partial<DataBufferOptions<TestRecord>>) {
  return new DataBuffer<TestRecord>({
    onData: () => undefined,
    getRowId: record => record.rowId,
    getRange: record => record,
    ...options,
  });
}
