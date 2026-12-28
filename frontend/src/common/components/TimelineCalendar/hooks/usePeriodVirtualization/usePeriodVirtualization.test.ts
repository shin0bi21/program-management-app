// This suite owns virtual period construction, range notifications, and date navigation.
import { act, renderHook } from '@testing-library/react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERIOD_WIDTH } from '../../types';
import { usePeriodVirtualization } from './usePeriodVirtualization';

type PeriodVirtualizationOptions = Parameters<typeof usePeriodVirtualization>[0];

vi.mock('@tanstack/react-virtual', () => ({ useVirtualizer: vi.fn() }));

const scrollToOffset = vi.fn<ReturnType<typeof useVirtualizer>['scrollToOffset']>();

describe('usePeriodVirtualization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWindow([1, 2, 3]);
  });

  it('announces the initial virtual range and newly built edges', () => {
    const onInitialPeriods = vi.fn<NonNullable<PeriodVirtualizationOptions['onInitialPeriods']>>();
    const onPeriodsBuilt = vi.fn<NonNullable<PeriodVirtualizationOptions['onPeriodsBuilt']>>();
    const options = {
      initialDate: '2026-08-10',
      initialOffset: 0,
      dateRange: { start: '2026-08-08', end: '2026-08-12' },
      onInitialPeriods,
      onPeriodsBuilt,
    };
    const { rerender } = renderHook(() => usePeriodVirtualization(options));

    expect(onInitialPeriods).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ key: '2026-08-10' }),
    ]));

    mockWindow([0, 1, 2, 3, 4]);
    rerender();

    expect(onPeriodsBuilt).toHaveBeenCalledWith([
      expect.objectContaining({ key: '2026-08-08' }),
    ], 'left');
    expect(onPeriodsBuilt).toHaveBeenCalledWith([
      expect.objectContaining({ key: '2026-08-12' }),
    ], 'right');
  });

  it('announces the window on screen when the initial callback arrives late', () => {
    const onInitialPeriods = vi.fn<NonNullable<PeriodVirtualizationOptions['onInitialPeriods']>>();
    const onPeriodsBuilt = vi.fn<NonNullable<PeriodVirtualizationOptions['onPeriodsBuilt']>>();
    const options: PeriodVirtualizationOptions = {
      initialDate: '2026-08-10',
      initialOffset: 0,
      dateRange: { start: '2026-08-08', end: '2026-08-12' },
      onPeriodsBuilt,
    };
    mockWindow([3, 4]);
    const { rerender } = renderHook(props => usePeriodVirtualization(props), { initialProps: options });

    mockWindow([0, 1]);
    rerender({ ...options, onInitialPeriods });

    expect(onPeriodsBuilt).not.toHaveBeenCalled();
    expect(onInitialPeriods).toHaveBeenCalledOnce();
    expect(onInitialPeriods.mock.calls[0]![0].map(period => period.key)).toEqual(['2026-08-08', '2026-08-09']);
  });

  it('scrolls to a requested date and resets data around that target', () => {
    const onPeriodsReset = vi.fn<NonNullable<PeriodVirtualizationOptions['onPeriodsReset']>>();
    const onPositionChange = vi.fn<NonNullable<PeriodVirtualizationOptions['onPositionChange']>>();
    const { result } = renderHook(() => usePeriodVirtualization({
      initialDate: '2026-08-10',
      initialOffset: 0,
      onPositionChange,
      onPeriodsReset,
    }));

    act(() => result.current.goToDate('2026-08-11'));

    // The 2,500-day window is centered on the initial date, and 14 days load on each side of the target.
    expect(scrollToOffset).toHaveBeenCalledWith(1251 * PERIOD_WIDTH, { align: 'start' });
    expect(onPositionChange).toHaveBeenCalledWith({ date: '2026-08-11', offset: 0 });
    const resetPeriods = onPeriodsReset.mock.calls[0]![0];
    expect(resetPeriods).toHaveLength(29);
    expect(resetPeriods[0].key).toBe('2026-07-28');
    expect(resetPeriods[28].key).toBe('2026-08-25');
  });

  it.each([
    [0, '2026-08-08'],
    [2 * PERIOD_WIDTH + 50, '2026-08-10'],
    // Zoomed browsers can stop just short of a column's edge.
    [2 * PERIOD_WIDTH - 0.4, '2026-08-10'],
    [9 * PERIOD_WIDTH, '2026-08-12'],
  ])('at scroll position %s reads %s as the first visible date', (scrollLeft, date) => {
    const { result } = renderHook(() => usePeriodVirtualization({
      initialDate: '2026-08-10', initialOffset: 0,
      dateRange: { start: '2026-08-08', end: '2026-08-12' },
    }));
    Object.assign(result.current.viewportRef, { current: { scrollLeft } });

    expect(result.current.getFirstVisibleDate()).toBe(date);
  });

  it('uses inclusive selected dates, including leap day, and clamps restored positions and navigation', () => {
    mockWindow([0, 1, 2]);
    const { result } = renderHook(() => usePeriodVirtualization({
      initialDate: '2035-01-01', initialOffset: 50,
      dateRange: { start: '2028-02-28', end: '2028-03-01' },
    }));
    expect(result.current.allPeriods.map(period => period.key)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(vi.mocked(useVirtualizer).mock.calls[vi.mocked(useVirtualizer).mock.calls.length - 1]?.[0]).toMatchObject({ count: 3, initialOffset: 2 * PERIOD_WIDTH });

    act(() => result.current.goToDate('2020-01-01'));
    expect(scrollToOffset).toHaveBeenLastCalledWith(0, { align: 'start' });
    act(() => result.current.goToDate('2040-01-01'));
    expect(scrollToOffset).toHaveBeenLastCalledWith(2 * PERIOD_WIDTH, { align: 'start' });
  });

  it('covers a multi-year range while exposing only its virtual window', () => {
    mockWindow([0, 1, 2]);
    const { result } = renderHook(() => usePeriodVirtualization({
      initialDate: '2026-01-01', initialOffset: 0,
      dateRange: { start: '2026-01-01', end: '2028-12-31' },
    }));
    expect(result.current.allPeriods).toHaveLength(1096);
    expect(result.current.allPeriods[result.current.allPeriods.length - 1]?.key).toBe('2028-12-31');
    expect(result.current.periods).toHaveLength(3);
  });

  it('rejects reversed dates before constructing periods', () => {
    expect(() => renderHook(() => usePeriodVirtualization({
      initialDate: '2026-01-01', initialOffset: 0,
      dateRange: { start: '2027-01-01', end: '2026-12-31' },
    }))).toThrow('Calendar date range must contain valid ordered dates');
  });
});

function mockWindow(indices: number[]) {
  vi.mocked(useVirtualizer).mockReturnValue({
    getVirtualItems: () => indices.map(virtualItem),
    getTotalSize: () => 5 * PERIOD_WIDTH,
    scrollOffset: 2 * PERIOD_WIDTH,
    scrollRect: { width: 300, height: 400 },
    scrollToOffset,
  } as never);
}

function virtualItem(index: number) {
  return { index, key: String(index), start: index * PERIOD_WIDTH, end: (index + 1) * PERIOD_WIDTH, size: PERIOD_WIDTH, lane: 0 };
}
