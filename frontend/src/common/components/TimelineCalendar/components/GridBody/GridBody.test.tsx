// Scope: verifies the visible slice and how presses, keys, and clicks reach the right item gesture.
import { createRef, type ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { usePointerSession } from '../../hooks/usePointerSession/usePointerSession';
import type { CalendarItem, CalendarRecord } from '../../types';
import { buildDayPeriod } from '../../utils/periods';
import GridBody from './GridBody';

const pointer = vi.hoisted(() => ({
  activeType: null,
  startPointerSession: vi.fn<ReturnType<typeof usePointerSession>['startPointerSession']>(() => true),
  suppressNextClick: vi.fn<() => void>(),
  isClickSuppressed: vi.fn<() => boolean>(() => false),
}));
vi.mock('../../hooks/usePointerSession/usePointerSession', () => ({ usePointerSession: () => pointer }));

const rows = [{ id: 'hidden' }, { id: 'visible' }];
const record = { id: 'item-1' };
const item: CalendarItem = {
  id: 'item-1',
  start: '2026-08-19',
  end: '2026-08-20',
  ariaLabel: 'Item',
  summary: 'Item',
  details: [],
  draggable: true,
  resizable: true,
};
const periods = ['2026-08-19', '2026-08-20', '2026-08-21'].map(buildDayPeriod);
const mousePress = { button: 0, pointerType: 'mouse' };

describe('GridBody', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows only the visible rows', () => {
    renderBody();

    expect(screen.queryByText('hidden')).not.toBeInTheDocument();
    expect(screen.getByRole('rowheader')).toHaveTextContent('visible');
  });

  it('starts a move from an item and a resize from its handle', () => {
    renderBody();

    fireEvent.pointerDown(screen.getByText('Item'), mousePress);
    expect(pointer.startPointerSession).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'item-move' }));

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Resize end of item-1' }), mousePress);
    expect(pointer.startPointerSession).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'item-resize' }));
    expect(pointer.startPointerSession).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['touch', 0],
    ['mouse', 2],
  ])('ignores a %s press with button %i', (pointerType, button) => {
    renderBody();

    fireEvent.pointerDown(screen.getByText('Item'), { pointerType, button });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Resize end of item-1' }), { pointerType, button });

    expect(pointer.startPointerSession).not.toHaveBeenCalled();
  });

  it('ignores presses outside an item, including inside its open menu', () => {
    renderBody({ getItem: () => ({ ...item, onEdit: vi.fn() }) });

    fireEvent.pointerDown(screen.getAllByRole('gridcell')[0], mousePress);
    fireEvent.click(screen.getByRole('button', { name: 'Item. Open actions' }));
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Edit' }), mousePress);

    expect(pointer.startPointerSession).not.toHaveBeenCalled();
  });

  it('resizes the source record from a focused handle', () => {
    const onItemResize = vi.fn();
    renderBody({ onItemResize });

    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize end of item-1' }), { key: 'ArrowRight' });

    expect(onItemResize).toHaveBeenCalledExactlyOnceWith({
      row: rows[1],
      record,
      edge: 'end',
      originalRange: { start: '2026-08-19', end: '2026-08-20' },
      nextRange: { start: '2026-08-19', end: '2026-08-21' },
    });
  });

  it('ignores the click left by a drag, then accepts the next one', () => {
    const onRowSelect = vi.fn();
    const onItemActivate = vi.fn();
    renderBody({ onRowSelect, onItemActivate });
    pointer.isClickSuppressed.mockReturnValueOnce(true);

    fireEvent.click(screen.getByText('Item'));
    expect(onRowSelect).not.toHaveBeenCalled();
    expect(onItemActivate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Item'));
    expect(onRowSelect).toHaveBeenCalledExactlyOnceWith(rows[1], 'item');
    expect(onItemActivate).toHaveBeenCalledOnce();
  });
});

/** Shows the second of two rows with one movable, resizable item. */
function renderBody(overrides: Partial<ComponentProps<typeof GridBody<CalendarRecord, CalendarRecord>>> = {}) {
  const viewportRef = createRef<HTMLDivElement>();

  return render(
    <div ref={viewportRef}>
      <GridBody
        first={1}
        last={2}
        viewportRef={viewportRef}
        periods={periods}
        allPeriods={periods}
        gridColumns="150px 0 repeat(3, 150px)"
        leadingPeriodWidth={0}
        rows={rows}
        records={{ visible: [record] }}
        renderRow={({ row }) => row.id}
        getItem={() => item}
        {...overrides}
      />
    </div>,
  );
}
