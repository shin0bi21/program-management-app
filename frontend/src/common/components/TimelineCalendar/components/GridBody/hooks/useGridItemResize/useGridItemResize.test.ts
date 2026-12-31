// Scope: verifies the resize preview, date bounds, and commit from a dragged handle or an arrow key.
import { renderHook } from '@testing-library/react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { usePointerSession } from '../../../../hooks/usePointerSession/usePointerSession';
import {
  PERIOD_WIDTH,
  ROW_HEADER_WIDTH,
  type CalendarItem,
  type CalendarRecord,
  type TimelineCalendarProps,
} from '../../../../types';
import { buildDayPeriod } from '../../../../utils/periods';
import useGridItemResize from './useGridItemResize';

type ResizeHandler = NonNullable<TimelineCalendarProps<CalendarRecord, CalendarRecord>['onItemResize']>;

const allPeriods = ['2026-08-19', '2026-08-20', '2026-08-21', '2026-08-22'].map(buildDayPeriod);
const row = { id: 'row-1' };
const record = { id: 'item-1' };
const item: CalendarItem = {
  id: 'item-1',
  start: '2026-08-19',
  end: '2026-08-20',
  ariaLabel: 'Item',
  summary: 'Item',
  details: [],
  resizable: true,
};

describe('useGridItemResize', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('ignores an item that is not resizable', () => {
    const { press, startPointerSession } = setup();

    press('end', { resizable: false });

    expect(startPointerSession).not.toHaveBeenCalled();
  });

  it('resizes the end through preview and release without changing its start', () => {
    const { press, viewport, onItemResize, suppressNextClick } = setup();
    const session = press('end');
    expect(session.captureElement).toBe(viewport);

    session.onActivate(pointer(1));
    session.onMove(pointer(2));
    expect(document.querySelector('.item-resize-preview')).toHaveTextContent('Calendar item');

    session.onEnd(pointer(2));
    expect(onItemResize).toHaveBeenCalledExactlyOnceWith({
      row,
      record,
      edge: 'end',
      originalRange: { start: '2026-08-19', end: '2026-08-20' },
      nextRange: { start: '2026-08-19', end: '2026-08-21' },
    });
    expect(suppressNextClick).toHaveBeenCalledOnce();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it.each([
    ['start', 0],
    ['end', 1],
  ] as const)('reports nothing but ignores the click when the %s returns to its date', (edge, originalIndex) => {
    const { press, onItemResize, suppressNextClick } = setup();
    const session = press(edge);

    session.onActivate(pointer(originalIndex));
    session.onMove(pointer(2));
    session.onMove(pointer(originalIndex));
    session.onEnd(pointer(originalIndex));

    expect(onItemResize).not.toHaveBeenCalled();
    expect(suppressNextClick).toHaveBeenCalledOnce();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it('keeps the click of a press that never becomes a drag', () => {
    const { press, onItemResize, suppressNextClick } = setup();

    press('end').onEnd(pointer(1));

    expect(onItemResize).not.toHaveBeenCalled();
    expect(suppressNextClick).not.toHaveBeenCalled();
  });

  it('cancels without reporting a resize or leaving the preview behind', () => {
    const { press, onItemResize } = setup();
    const session = press('end');

    session.onActivate(pointer(1));
    session.onMove(pointer(2));
    session.onCancel('pointer-cancel');

    expect(onItemResize).not.toHaveBeenCalled();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it.each([
    ['start', 'ArrowLeft', '2026-08-20', '2026-08-21', { start: '2026-08-19', end: '2026-08-21' }],
    ['start', 'ArrowRight', '2026-08-20', '2026-08-21', { start: '2026-08-21', end: '2026-08-21' }],
    ['end', 'ArrowLeft', '2026-08-20', '2026-08-21', { start: '2026-08-20', end: '2026-08-20' }],
    ['end', 'ArrowRight', '2026-08-20', '2026-08-21', { start: '2026-08-20', end: '2026-08-22' }],
    // The opposite edge is outside the loaded days.
    ['start', 'ArrowRight', '2026-08-20', '2026-08-24', { start: '2026-08-21', end: '2026-08-24' }],
    ['end', 'ArrowLeft', '2026-08-17', '2026-08-21', { start: '2026-08-17', end: '2026-08-20' }],
  ] as const)('moves the %s one day with %s', (edge, key, start, end, nextRange) => {
    const { pressKey, onItemResize } = setup();

    const preventDefault = pressKey(edge, key, { start, end });

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onItemResize).toHaveBeenCalledExactlyOnceWith({ row, record, edge, originalRange: { start, end }, nextRange });
  });

  it.each([
    ['start', 'ArrowLeft', '2026-08-19', '2026-08-20'],
    ['end', 'ArrowRight', '2026-08-20', '2026-08-22'],
    ['start', 'ArrowRight', '2026-08-20', '2026-08-20'],
    ['end', 'ArrowLeft', '2026-08-20', '2026-08-20'],
  ] as const)('stops the %s at its limit with %s', (edge, key, start, end) => {
    const { pressKey, onItemResize } = setup();

    pressKey(edge, key, { start, end });

    expect(onItemResize).not.toHaveBeenCalled();
  });

  it('leaves other keys to the browser', () => {
    const { pressKey, onItemResize } = setup();

    const preventDefault = pressKey('end', 'Tab');

    expect(preventDefault).not.toHaveBeenCalled();
    expect(onItemResize).not.toHaveBeenCalled();
  });
});

/** Renders the hook with a source item in a viewport. @example setup().press('end') // the session of a new resize */
function setup() {
  const viewport = document.createElement('div');
  const source = document.createElement('div');
  source.textContent = 'Calendar item';
  viewport.appendChild(source);
  document.body.appendChild(viewport);

  const startPointerSession = vi.fn<ReturnType<typeof usePointerSession>['startPointerSession']>(() => true);
  const suppressNextClick = vi.fn<() => void>();
  const onItemResize = vi.fn<ResizeHandler>();
  const { result } = renderHook(() => useGridItemResize({
    allPeriods,
    onItemResize,
    viewportRef: { current: viewport },
    pointer: { startPointerSession, suppressNextClick },
  }));

  /** Presses a handle and returns the session it started. */
  function press(edge: 'start' | 'end', overrides: Partial<CalendarItem> = {}) {
    const event = { pointerId: 7, clientX: periodCenter(edge === 'start' ? 0 : 1), clientY: 60 } as ReactPointerEvent;
    result.current.startResize(event, source, edge, { row, record, item: { ...item, ...overrides } });
    return startPointerSession.mock.calls[0]?.[0] as Parameters<ReturnType<typeof usePointerSession>['startPointerSession']>[0];
  }

  /** Presses a key on a focused handle and returns its preventDefault spy. */
  function pressKey(edge: 'start' | 'end', key: string, overrides: Partial<CalendarItem> = {}) {
    const preventDefault = vi.fn<() => void>();
    const event = { key, preventDefault } as unknown as KeyboardEvent;
    result.current.resizeByKeyboard(event, edge, { row, record, item: { ...item, ...overrides } });
    return preventDefault;
  }

  return { press, pressKey, viewport, startPointerSession, suppressNextClick, onItemResize };
}

/** Builds a pointer event over the middle of a day column. @example pointer(0) // middle of August 19 */
function pointer(periodIndex: number) {
  return Object.assign(new Event('pointermove'), { clientX: periodCenter(periodIndex), clientY: 60 }) as PointerEvent;
}

function periodCenter(periodIndex: number) {
  return ROW_HEADER_WIDTH + (periodIndex + 0.5) * PERIOD_WIDTH;
}
