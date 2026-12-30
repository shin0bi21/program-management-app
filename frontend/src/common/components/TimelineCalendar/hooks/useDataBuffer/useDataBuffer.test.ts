// This suite owns the React buffer adapter's gating, lifecycle, loading, retry, record identity, and mutation wiring.
import { StrictMode, createElement, useEffect, useRef } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildInitialDayPeriods } from '../../utils/periods';
import { ApiError } from '../../../../../http/errors';
import { useDataBuffer } from './useDataBuffer';

interface TestRecord {
  id: string;
  rowId: string;
  date: string;
}

type BufferOptions = Parameters<typeof useDataBuffer<TestRecord>>[0];

const placement: Pick<BufferOptions, 'getRowId' | 'getRange' | 'dateRange'> = {
  dateRange: { start: '2026-01-01', end: '2027-12-31' },
  getRowId: record => record.rowId,
  getRange: record => ({ start: record.date, end: record.date }),
};

describe('useDataBuffer', () => {
  // 1. Gating, lifecycle, and cleanup.
  it('accepts initial periods only once ready', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('task-1')]);
    const boundedPeriods = buildInitialDayPeriods('2026-08-09', 1);
    const { result, rerender } = renderHook(
      ({ ready, resetKey }) => useDataBuffer<TestRecord>({ ...placement, load, ready, resetKey }),
      { initialProps: { ready: false, resetKey: 'pending' } },
    );

    expect(result.current.initialize).toBeUndefined();
    rerender({ ready: false, resetKey: 'pending-2' });
    expect(result.current.loading).toBe(true);
    expect(load).not.toHaveBeenCalled();

    rerender({ ready: true, resetKey: 'ready' });
    expect(load).not.toHaveBeenCalled();

    act(() => result.current.initialize!(boundedPeriods));
    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('task-1')]));
    expect(result.current.loading).toBe(false);
    expect(load).toHaveBeenCalledOnce();
    expect(load.mock.calls[0][0].start).toBe('2026-06-28');
  });

  it('stops loading once ready without dates, then loads when dates arrive', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('task-1')]);
    const { result, rerender } = renderHook(
      ({ ready, dateRange }) => useDataBuffer<TestRecord>({ ...placement, load, ready, dateRange }),
      { initialProps: { ready: false, dateRange: undefined as BufferOptions['dateRange'] } },
    );
    expect(result.current.loading).toBe(true);

    rerender({ ready: true, dateRange: undefined });
    expect(result.current.loading).toBe(false);
    expect(result.current.initialize).toBeUndefined();

    rerender({ ready: true, dateRange: placement.dateRange });
    expect(result.current.loading).toBe(true);
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(load).toHaveBeenCalledOnce();
  });

  it('restarts an interrupted initialization during StrictMode effect replay', async () => {
    const load = vi.fn<BufferOptions['load']>((_range, signal: AbortSignal) => {
      if (load.mock.calls.length === 1) {
        return new Promise<TestRecord[]>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      }
      return Promise.resolve([makeRecord('current')]);
    });
    const { result } = renderHook(() => {
      const buffer = useDataBuffer<TestRecord>({ ...placement, load });
      const { initialize } = buffer;
      const initialized = useRef(false);
      useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;
        initialize!(buildInitialDayPeriods('2026-08-09', 1));
      }, [initialize]);
      return buffer;
    }, { wrapper: ({ children }) => createElement(StrictMode, null, children) });

    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('current')]));
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[0][1].aborted).toBe(true);
    expect(load.mock.calls[1][1].aborted).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('clears records, returns to loading, and re-initializes when resetKey changes', async () => {
    const firstLoad = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('old')]);
    let resolveNext!: (records: TestRecord[]) => void;
    const secondLoad = vi.fn<BufferOptions['load']>(() => new Promise(resolve => { resolveNext = resolve; }));
    const periods = buildInitialDayPeriods('2026-08-09', 1);
    const { result, rerender } = renderHook(
      ({ load, resetKey }) => useDataBuffer<TestRecord>({ ...placement, load, resetKey }),
      { initialProps: { load: firstLoad, resetKey: 'v1' } },
    );

    act(() => result.current.initialize!(periods));
    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('old')]));
    expect(result.current.loading).toBe(false);

    rerender({ load: secondLoad, resetKey: 'v2' });

    expect(result.current.loading).toBe(true);
    expect(result.current.records).toEqual({});
    await waitFor(() => expect(secondLoad).toHaveBeenCalledOnce());

    await act(async () => resolveNext([makeRecord('new')]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.records.staff).toEqual([makeRecord('new')]);
  });

  it('clears stale periods and waits for fresh initialize when the date range changes', async () => {
    const firstLoad = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('cycle-1')]);
    const secondLoad = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('cycle-2', { date: '2027-01-10' })]);
    const cycle1Periods = buildInitialDayPeriods('2026-08-09', 1);
    const cycle2Periods = buildInitialDayPeriods('2027-01-10', 1);
    const { result, rerender } = renderHook(
      ({ load, dateRange }) => useDataBuffer<TestRecord>({ ...placement, load, dateRange, resetKey: 'same' }),
      { initialProps: { load: firstLoad, dateRange: { start: '2026-07-01', end: '2026-09-01' } } },
    );

    act(() => result.current.initialize!(cycle1Periods));
    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('cycle-1')]));
    expect(result.current.loading).toBe(false);

    rerender({ load: secondLoad, dateRange: { start: '2027-01-01', end: '2027-03-01' } });

    expect(result.current.loading).toBe(true);
    expect(result.current.records).toEqual({});
    expect(secondLoad).not.toHaveBeenCalled();

    act(() => result.current.initialize!(cycle2Periods));
    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('cycle-2', { date: '2027-01-10' })]));
    expect(result.current.loading).toBe(false);
    expect(secondLoad).toHaveBeenCalledOnce();
  });

  it('aborts pending loads and skips queued edges after unmount', async () => {
    let resolveLoad!: (records: TestRecord[]) => void;
    const load = vi.fn<BufferOptions['load']>((_range, _signal: AbortSignal) => new Promise<TestRecord[]>(resolve => { resolveLoad = resolve; }));
    const { result, unmount } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => {
      result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1));
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right');
    });
    const signal = load.mock.calls[0][1];
    unmount();

    expect(signal.aborted).toBe(true);
    await act(async () => resolveLoad([]));
    expect(load).toHaveBeenCalledOnce();
  });

  // 2. Callback sync and error formatting.
  it('uses the latest committed loader when resetting the retained buffer', async () => {
    const initialLoad = vi.fn<BufferOptions['load']>().mockResolvedValue([]);
    const nextLoad = vi.fn<BufferOptions['load']>().mockResolvedValue([]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result, rerender } = renderHook(({ load }) => useDataBuffer<TestRecord>({ ...placement, load }), {
      initialProps: { load: initialLoad },
    });

    act(() => result.current.initialize!(periods));
    await waitFor(() => expect(initialLoad).toHaveBeenCalledOnce());

    rerender({ load: nextLoad });
    act(() => result.current.reset(periods));

    await waitFor(() => expect(nextLoad).toHaveBeenCalledOnce());
    expect(initialLoad).toHaveBeenCalledOnce();
  });

  it('preserves a backend account error instead of replacing it with a generic load error', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValue(new ApiError(403, 'Account is inactive'));
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => result.current.initialize!(periods));

    await waitFor(() => expect(result.current.error).toBe('Account is inactive'));
  });

  // 3. Failure retention, retries, and edge recovery.
  it('keeps initialization failures visible when an edge was built while loading and retries real requests', async () => {
    let rejectInitial!: (error: Error) => void;
    const load = vi.fn<BufferOptions['load']>()
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectInitial = reject; }))
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => {
      result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1));
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right');
    });
    act(() => rejectInitial(new Error('initial offline')));

    await waitFor(() => expect(result.current.error).toBe('initial offline'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toBeNull());
    expect(load).toHaveBeenCalledTimes(3);
    expect(load.mock.calls.map(([range]) => range.start)).toEqual(['2026-06-28', '2026-06-28', '2026-09-21']);
  });

  it('clears an initial failure when later scrolling successfully initializes the buffer', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValueOnce(new Error('initial offline')).mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.error).toBe('initial offline'));

    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right'));

    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(result.current.error).toBeNull());
  });

  it('retains both edge failures until each failed operation succeeds', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('left offline'))
      .mockRejectedValueOnce(new Error('right offline'))
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('right still offline'))
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 3)));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-07-18', 1), 'left');
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right');
    });
    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(result.current.error).toBe('left offline'));
    act(() => result.current.retry());

    await waitFor(() => expect(load).toHaveBeenCalledTimes(5));
    await waitFor(() => expect(result.current.error).toBe('right still offline'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toBeNull());
    expect(load).toHaveBeenCalledTimes(6);
  });

  it('retries the latest failed range when the same edge fails at successive viewports', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('October offline'))
      .mockRejectedValueOnce(new Error('December offline'))
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));

    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-10-01', 1), 'right'));
    await waitFor(() => expect(result.current.error).toBe('October offline'));
    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right'));
    await waitFor(() => expect(result.current.error).toBe('December offline'));
    const failedRange = load.mock.lastCall?.[0];
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.error).toBeNull());
    expect(load).toHaveBeenCalledTimes(4);
    expect(load).toHaveBeenLastCalledWith(failedRange, expect.any(AbortSignal));
  });

  it('clears a recovered edge on normal loading while retaining the other edge failure', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('left offline'))
      .mockRejectedValueOnce(new Error('right offline'))
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-07-18', 1), 'left'));
    await waitFor(() => expect(result.current.error).toBe('left offline'));
    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-10-01', 1), 'right'));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));

    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right'));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(4));
    expect(result.current.error).toBe('left offline');
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.error).toBeNull());
    expect(load).toHaveBeenCalledTimes(5);
    expect(load.mock.lastCall?.[0].start).toBe('2026-06-06');
  });

  it('ignores an older queued edge failure when the latest viewport load succeeds', async () => {
    let rejectOctober!: (error: Error) => void;
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectOctober = reject; }))
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-10-01', 1), 'right'));
    await waitFor(() => expect(rejectOctober).toBeTypeOf('function'));

    act(() => {
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right');
      rejectOctober(new Error('October offline'));
    });

    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    expect(load.mock.lastCall?.[0].start).toBe('2026-10-20');
    expect(load.mock.lastCall?.[0].end).toBe('2027-01-12');
    expect(result.current.error).toBeNull();
    act(() => result.current.retry());
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('discards failed operations from the old window when resetting', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValueOnce(new Error('old window offline')).mockResolvedValue([]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));
    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.error).toBe('old window offline'));

    act(() => result.current.reset(buildInitialDayPeriods('2027-08-09', 1)));

    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.error).toBeNull());
    act(() => result.current.retry());
    expect(load).toHaveBeenCalledTimes(2);
  });

  // 4. Record identity and memoization.
  it('keeps one record when a response repeats its id', async () => {
    const record = makeRecord('task-1');
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue([record, record]);
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => result.current.initialize!(periods));

    await waitFor(() => expect(result.current.records.staff).toEqual([record]));
  });

  it('preserves record references when buffered data is unchanged', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue([makeRecord('task-1')]);
    const { result, rerender } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.records.staff).toEqual([makeRecord('task-1')]));
    const records = result.current.records;

    rerender();

    expect(result.current.records).toBe(records);
    expect(result.current.records.staff).toBe(records.staff);
  });

  it('reuses untouched row arrays when another row is upserted or removed', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue([
      makeRecord('task-1', { rowId: 'staff-1' }),
      makeRecord('task-2', { rowId: 'staff-2' }),
    ]);
    const { result } = renderHook(() => useDataBuffer<TestRecord>({ ...placement, load }));

    act(() => result.current.initialize!(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.records['staff-2']).toEqual([makeRecord('task-2', { rowId: 'staff-2' })]));
    const staffTwoRecords = result.current.records['staff-2'];

    const updated = makeRecord('task-1', { rowId: 'staff-1' });
    act(() => result.current.upsertRecord(updated));
    expect(result.current.records['staff-1']).toEqual([updated]);
    expect(result.current.records['staff-1']?.[0]).toBe(updated);
    expect(result.current.records['staff-2']).toBe(staffTwoRecords);

    act(() => result.current.removeRecord(updated));
    expect(result.current.records['staff-1']).toEqual([]);
    expect(result.current.records['staff-2']).toBe(staffTwoRecords);
  });
});

/** Builds a one-day record in the staff row. @example makeRecord('task-1', { rowId: 'staff-2' }) */
function makeRecord(id: string, overrides: Partial<TestRecord> = {}): TestRecord {
  return { id, rowId: 'staff', date: '2026-08-09', ...overrides };
}
