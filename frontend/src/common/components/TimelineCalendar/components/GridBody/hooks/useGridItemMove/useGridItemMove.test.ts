// Scope: verifies the drag preview, snapped destination, permission check, and commit of an item move.
import { renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { usePointerSession } from '../../../../hooks/usePointerSession/usePointerSession';
import {
  PERIOD_WIDTH,
  ROW_HEADER_WIDTH,
  type CalendarItem,
  type CalendarRecord,
  type TimelineCalendarProps,
} from '../../../../types';
import useGridItemMove from './useGridItemMove';

type MoveProps = TimelineCalendarProps<CalendarRecord, CalendarRecord>;

const START_X = ROW_HEADER_WIDTH + 50;
const START_Y = 60;
const rows = [{ id: 'row-1' }, { id: 'row-2' }];
const record = { id: 'item-1' };
const item: CalendarItem = {
  id: 'item-1',
  start: '2026-08-19',
  end: '2026-08-20',
  ariaLabel: 'Item',
  summary: 'Item',
  details: [],
  draggable: true,
};

describe('useGridItemMove', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (document as Partial<Document>).elementFromPoint;
    document.body.replaceChildren();
  });

  it('ignores an item that is not draggable', () => {
    const { press, startPointerSession } = setup();

    press({ draggable: false });

    expect(startPointerSession).not.toHaveBeenCalled();
  });

  it.each([
    ['2026-08-19', '2026-08-20'],
    ['2026-08-20', '2026-08-21'],
  ])('moves an item ending %s one day later and to the row under the pointer', (end, nextEnd) => {
    const { press, source, viewport, onItemMove, suppressNextClick } = setup();
    const session = press({ end });
    expect(session.captureElement).toBe(viewport);

    session.onActivate(pointer(0));
    session.onMove(pointer(PERIOD_WIDTH));
    expect(source).toHaveClass('moving');
    expect(document.querySelector('.item-move-preview')).toHaveTextContent('Calendar item');

    session.onEnd(pointer(PERIOD_WIDTH));
    expect(onItemMove).toHaveBeenCalledExactlyOnceWith({
      row: rows[0],
      record,
      originalRange: { start: '2026-08-19', end },
      nextRange: { start: '2026-08-20', end: nextEnd },
      destinationRow: rows[1],
    });
    expect(suppressNextClick).toHaveBeenCalledOnce();
    expect(source).not.toHaveClass('moving');
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it('keeps the click of a press that never becomes a drag', () => {
    const { press, onItemMove, suppressNextClick } = setup();

    press().onEnd(pointer(0));

    expect(onItemMove).not.toHaveBeenCalled();
    expect(suppressNextClick).not.toHaveBeenCalled();
  });

  it('reports nothing when dropped on its original row and dates', () => {
    const { press, onItemMove } = setup({ rowUnderPointer: 'row-1' });
    const session = press();

    session.onActivate(pointer(0));
    session.onMove(pointer(20));
    session.onEnd(pointer(20));

    expect(onItemMove).not.toHaveBeenCalled();
  });

  it('cancels without reporting a move or leaving the preview behind', () => {
    const { press, source, onItemMove } = setup();
    const session = press();

    session.onActivate(pointer(0));
    session.onMove(pointer(PERIOD_WIDTH));
    session.onCancel('window-blur');

    expect(onItemMove).not.toHaveBeenCalled();
    expect(source).not.toHaveClass('moving');
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it('drops on the latest rows after the source item leaves the page', () => {
    const { press, source, rerender, onItemMove } = setup();
    const latestItemMove = vi.fn<NonNullable<MoveProps['onItemMove']>>();
    const latestRows = [{ id: 'row-1' }, { id: 'row-2', name: 'Renamed' }];
    const session = press();

    session.onActivate(pointer(0));
    session.onMove(pointer(PERIOD_WIDTH));
    source.remove();
    rerender({ rows: latestRows, onItemMove: latestItemMove });
    session.onEnd(pointer(PERIOD_WIDTH));

    expect(onItemMove).not.toHaveBeenCalled();
    expect(latestItemMove).toHaveBeenCalledOnce();
    expect(latestItemMove.mock.calls[0]![0].destinationRow).toBe(latestRows[1]);
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it('ignores the click after a drop the page does not allow', () => {
    const canItemMove = vi.fn<NonNullable<MoveProps['canItemMove']>>(() => false);
    const { press, onItemMove, suppressNextClick } = setup({ canItemMove });
    const session = press();

    session.onActivate(pointer(0));
    session.onMove(pointer(PERIOD_WIDTH));
    session.onEnd(pointer(PERIOD_WIDTH));

    expect(canItemMove).toHaveBeenCalledOnce();
    expect(onItemMove).not.toHaveBeenCalled();
    expect(suppressNextClick).toHaveBeenCalledOnce();
  });
});

/** Renders the hook with a source item in a viewport. @example setup().press() // the pointer session of a new move */
function setup({ rowUnderPointer = 'row-2', canItemMove }: {
  rowUnderPointer?: string;
  canItemMove?: MoveProps['canItemMove'];
} = {}) {
  const viewport = document.createElement('div');
  const rowElement = document.createElement('div');
  const source = document.createElement('div');
  rowElement.dataset.rowId = rowUnderPointer;
  source.textContent = 'Calendar item';
  rowElement.appendChild(source);
  viewport.appendChild(rowElement);
  document.body.appendChild(viewport);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => rowElement });

  const startPointerSession = vi.fn<ReturnType<typeof usePointerSession>['startPointerSession']>(() => true);
  const suppressNextClick = vi.fn<() => void>();
  const onItemMove = vi.fn<NonNullable<MoveProps['onItemMove']>>();
  const initialProps: Pick<MoveProps, 'rows' | 'canItemMove' | 'onItemMove'> = { rows, canItemMove, onItemMove };
  const { result, rerender } = renderHook(props => useGridItemMove({
    ...props,
    viewportRef: { current: viewport },
    pointer: { startPointerSession, suppressNextClick },
  }), { initialProps });

  /** Presses the item and returns the session it started. */
  function press(overrides: Partial<CalendarItem> = {}) {
    const event = { pointerId: 7, clientX: START_X, clientY: START_Y } as ReactPointerEvent;
    result.current(event, source, { row: rows[0], record, item: { ...item, ...overrides } });
    return startPointerSession.mock.calls[0]?.[0] as Parameters<ReturnType<typeof usePointerSession>['startPointerSession']>[0];
  }

  return { press, viewport, source, rerender, startPointerSession, suppressNextClick, onItemMove };
}

/** Builds a pointer event some pixels right of the press. @example pointer(PERIOD_WIDTH) // one column right */
function pointer(distance: number) {
  return Object.assign(new Event('pointermove'), { clientX: START_X + distance, clientY: START_Y }) as PointerEvent;
}
