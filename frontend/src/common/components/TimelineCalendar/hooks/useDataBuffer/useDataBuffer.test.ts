// This suite owns the React buffer adapter's gating, lifecycle, loading, retry, flattening, and mutation wiring.
import { StrictMode, createElement, useEffect, useRef } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildInitialDayPeriods } from '../../utils/periods';
import { ApiError } from '../../../../../http/errors';
import { useDataBuffer } from './useDataBuffer';
import type { RowPeriodData } from './DataBuffer';

describe('useDataBuffer', () => {
  type Item = { id: string };
  type BufferOptions = Parameters<typeof useDataBuffer<Item>>[0];

  // 1. Gating, lifecycle, and cleanup.
  it('ignores periods reported while disabled and waits for fresh periods after enabling', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue({ staff: { '2026-08-09': [{ id: 'task-1' }] } });
    const stalePeriods = buildInitialDayPeriods('2025-01-01', 1);
    const boundedPeriods = buildInitialDayPeriods('2026-08-09', 1);
    const { result, rerender } = renderHook(
      ({ enabled, resetKey }) => useDataBuffer<Item>({ load, getItemId: item => item.id, enabled, resetKey }),
      { initialProps: { enabled: false, resetKey: 'pending' } },
    );

    act(() => result.current.initialize(stalePeriods));
    rerender({ enabled: false, resetKey: 'pending-2' });
    expect(result.current.loading).toBe(true);
    expect(load).not.toHaveBeenCalled();

    rerender({ enabled: true, resetKey: 'ready' });
    expect(load).not.toHaveBeenCalled();

    act(() => result.current.initialize(boundedPeriods));
    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'task-1' }]));
    expect(result.current.loading).toBe(false);
    expect(load).toHaveBeenCalledOnce();
    expect(load.mock.calls[0][0].start.key).toBe('2026-06-28');
  });

  it('restarts an interrupted initialization during StrictMode effect replay', async () => {
    const load = vi.fn<BufferOptions['load']>((_range, signal: AbortSignal) => {
      if (load.mock.calls.length === 1) {
        return new Promise<RowPeriodData<Item>>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      }
      return Promise.resolve({ staff: { '2026-08-09': [{ id: 'current' }] } });
    });
    const { result } = renderHook(() => {
      const buffer = useDataBuffer<Item>({ load, getItemId: item => item.id });
      const { initialize } = buffer;
      const initialized = useRef(false);
      useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;
        initialize(buildInitialDayPeriods('2026-08-09', 1));
      }, [initialize]);
      return buffer;
    }, { wrapper: ({ children }) => createElement(StrictMode, null, children) });

    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'current' }]));
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[0][1].aborted).toBe(true);
    expect(load.mock.calls[1][1].aborted).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('clears items, returns to loading, and re-initializes when resetKey changes', async () => {
    const firstLoad = vi.fn<BufferOptions['load']>().mockResolvedValue({ staff: { '2026-08-09': [{ id: 'old' }] } });
    let resolveNext!: (data: RowPeriodData<Item>) => void;
    const secondLoad = vi.fn<BufferOptions['load']>(() => new Promise(resolve => { resolveNext = resolve; }));
    const periods = buildInitialDayPeriods('2026-08-09', 1);
    const { result, rerender } = renderHook(
      ({ load, resetKey }) => useDataBuffer<Item>({ load, getItemId: item => item.id, resetKey }),
      { initialProps: { load: firstLoad, resetKey: 'v1' } },
    );

    act(() => result.current.initialize(periods));
    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'old' }]));
    expect(result.current.loading).toBe(false);

    rerender({ load: secondLoad, resetKey: 'v2' });

    expect(result.current.loading).toBe(true);
    expect(result.current.items).toEqual({});
    await waitFor(() => expect(secondLoad).toHaveBeenCalledOnce());

    await act(async () => resolveNext({ staff: { '2026-08-09': [{ id: 'new' }] } }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items.staff).toEqual([{ id: 'new' }]);
  });

  it('clears stale periods and waits for fresh initialize when rangeKey changes', async () => {
    const firstLoad = vi.fn<BufferOptions['load']>().mockResolvedValue({ staff: { '2026-08-09': [{ id: 'cycle-1' }] } });
    const secondLoad = vi.fn<BufferOptions['load']>().mockResolvedValue({ staff: { '2027-01-10': [{ id: 'cycle-2' }] } });
    const cycle1Periods = buildInitialDayPeriods('2026-08-09', 1);
    const cycle2Periods = buildInitialDayPeriods('2027-01-10', 1);
    const { result, rerender } = renderHook(
      ({ load, rangeKey }) => useDataBuffer<Item>({ load, getItemId: item => item.id, rangeKey, resetKey: 'same' }),
      { initialProps: { load: firstLoad, rangeKey: '2026-07-01:2026-09-01' } },
    );

    act(() => result.current.initialize(cycle1Periods));
    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'cycle-1' }]));
    expect(result.current.loading).toBe(false);

    rerender({ load: secondLoad, rangeKey: '2027-01-01:2027-03-01' });

    expect(result.current.loading).toBe(true);
    expect(result.current.items).toEqual({});
    expect(secondLoad).not.toHaveBeenCalled();

    act(() => result.current.initialize(cycle2Periods));
    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'cycle-2' }]));
    expect(result.current.loading).toBe(false);
    expect(secondLoad).toHaveBeenCalledOnce();
  });

  it('aborts pending loads and skips queued edges after unmount', async () => {
    let resolveLoad!: (data: RowPeriodData<Item>) => void;
    const load = vi.fn<BufferOptions['load']>((_range, _signal: AbortSignal) => new Promise<RowPeriodData<Item>>(resolve => { resolveLoad = resolve; }));
    const { result, unmount } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));

    act(() => {
      result.current.initialize(buildInitialDayPeriods('2026-08-09', 1));
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right');
    });
    const signal = load.mock.calls[0][1];
    unmount();

    expect(signal.aborted).toBe(true);
    await act(async () => resolveLoad({}));
    expect(load).toHaveBeenCalledOnce();
  });

  // 2. Callback sync and error formatting.
  it('uses the latest committed loader when resetting the retained buffer', async () => {
    const initialLoad = vi.fn<BufferOptions['load']>().mockResolvedValue({});
    const nextLoad = vi.fn<BufferOptions['load']>().mockResolvedValue({});
    const getItemId = (item: Item) => item.id;
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result, rerender } = renderHook(({ load }) => useDataBuffer<Item>({ load, getItemId }), {
      initialProps: { load: initialLoad },
    });

    act(() => result.current.initialize(periods));
    await waitFor(() => expect(initialLoad).toHaveBeenCalledOnce());

    rerender({ load: nextLoad });
    act(() => result.current.reset(periods));

    await waitFor(() => expect(nextLoad).toHaveBeenCalledOnce());
    expect(initialLoad).toHaveBeenCalledOnce();
  });

  it('preserves a backend account error instead of replacing it with a generic load error', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValue(new ApiError(403, 'Account is inactive'));
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));

    act(() => result.current.initialize(periods));

    await waitFor(() => expect(result.current.error).toBe('Account is inactive'));
  });

  // 3. Failure retention, retries, and edge recovery.
  it('keeps initialization failures visible when an edge was built while loading and retries real requests', async () => {
    let rejectInitial!: (error: Error) => void;
    const load = vi.fn<BufferOptions['load']>()
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectInitial = reject; }))
      .mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));

    act(() => {
      result.current.initialize(buildInitialDayPeriods('2026-08-09', 1));
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right');
    });
    act(() => rejectInitial(new Error('initial offline')));

    await waitFor(() => expect(result.current.error).toBe('initial offline'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toBeNull());
    expect(load).toHaveBeenCalledTimes(3);
    expect(load.mock.calls.map(([range]) => range.direction)).toEqual(['initial', 'initial', 'right']);
  });

  it('clears an initial failure when later scrolling successfully initializes the buffer', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValueOnce(new Error('initial offline')).mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.error).toBe('initial offline'));

    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-08-31', 1), 'right'));

    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(result.current.error).toBeNull());
  });

  it('retains both edge failures until each failed operation succeeds', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('left offline'))
      .mockRejectedValueOnce(new Error('right offline'))
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('right still offline'))
      .mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 3)));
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
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('October offline'))
      .mockRejectedValueOnce(new Error('December offline'))
      .mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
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
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('left offline'))
      .mockRejectedValueOnce(new Error('right offline'))
      .mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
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
    expect(load.mock.lastCall?.[0].direction).toBe('left');
  });

  it('ignores an older queued edge failure when the latest viewport load succeeds', async () => {
    let rejectOctober!: (error: Error) => void;
    const load = vi.fn<BufferOptions['load']>().mockResolvedValueOnce({})
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectOctober = reject; }))
      .mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    act(() => result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-10-01', 1), 'right'));
    await waitFor(() => expect(rejectOctober).toBeTypeOf('function'));

    act(() => {
      result.current.onPeriodsBuilt(buildInitialDayPeriods('2026-12-01', 1), 'right');
      rejectOctober(new Error('October offline'));
    });

    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    expect(load.mock.lastCall?.[0].start.key).toBe('2026-10-20');
    expect(load.mock.lastCall?.[0].end.key).toBe('2027-01-12');
    expect(result.current.error).toBeNull();
    act(() => result.current.retry());
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('discards failed operations from the old window when resetting', async () => {
    const load = vi.fn<BufferOptions['load']>().mockRejectedValueOnce(new Error('old window offline')).mockResolvedValue({});
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: item => item.id }));
    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.error).toBe('old window offline'));

    act(() => result.current.reset(buildInitialDayPeriods('2027-08-09', 1)));

    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.error).toBeNull());
    act(() => result.current.retry());
    expect(load).toHaveBeenCalledTimes(2);
  });

  // 4. Flattening and memoization.
  it('deduplicates buffered items by id within each row', async () => {
    const item = { id: 'task-1' };
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue({
      staff: { '2026-08-09': [item], '2026-08-10': [item] },
    });
    const periods = buildInitialDayPeriods('2026-08-09', 3);
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: value => value.id }));

    act(() => result.current.initialize(periods));

    await waitFor(() => expect(result.current.items.staff).toEqual([item]));
  });

  it('preserves flattened item references when buffered data is unchanged', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue({ staff: { '2026-08-09': [{ id: 'task-1' }] } });
    const getItemId = (value: Item) => value.id;
    const { result, rerender } = renderHook(() => useDataBuffer<Item>({ load, getItemId }));

    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.items.staff).toEqual([{ id: 'task-1' }]));
    const items = result.current.items;

    rerender();

    expect(result.current.items).toBe(items);
    expect(result.current.items.staff).toBe(items.staff);
  });

  it('reuses untouched row arrays when another row is upserted or removed', async () => {
    const load = vi.fn<BufferOptions['load']>().mockResolvedValue({
      'staff-1': { '2026-08-09': [{ id: 'task-1' }] },
      'staff-2': { '2026-08-09': [{ id: 'task-2' }] },
    });
    const { result } = renderHook(() => useDataBuffer<Item>({ load, getItemId: value => value.id }));

    act(() => result.current.initialize(buildInitialDayPeriods('2026-08-09', 1)));
    await waitFor(() => expect(result.current.items['staff-2']).toEqual([{ id: 'task-2' }]));
    const staffTwoItems = result.current.items['staff-2'];

    const updated = { id: 'task-1' };
    act(() => result.current.upsertItem('staff-1', '2026-08-09', updated));
    expect(result.current.items['staff-1']).toEqual([updated]);
    expect(result.current.items['staff-1']?.[0]).toBe(updated);
    expect(result.current.items['staff-2']).toBe(staffTwoItems);

    act(() => result.current.removeItem('task-1'));
    expect(result.current.items['staff-1']).toEqual([]);
    expect(result.current.items['staff-2']).toBe(staffTwoItems);
  });
});
