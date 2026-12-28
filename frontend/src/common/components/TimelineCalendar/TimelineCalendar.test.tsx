// Scope: verifies TimelineCalendar composition, grid semantics, selection, and item construction.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDate } from '../../utils/date';
import TimelineCalendar from './TimelineCalendar';
import { PERIOD_WIDTH, type CalendarItem, type TimelineCalendarProps } from './types';
import { addDays } from './utils/periods';

interface TestRow { id: string; name: string }
interface TestItem { id: string; start: string; end: string }
type CalendarProps = TimelineCalendarProps<TestRow, TestItem>;

const rows: TestRow[] = [
  { id: 'staff-1', name: 'Zoe Wilson' },
  { id: 'staff-2', name: 'Alex Morgan' },
];

describe('TimelineCalendar', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(element: Element) {
        const target = element as HTMLElement;
        this.callback([{
          target,
          contentRect: { width: target.clientWidth, height: target.clientHeight },
          borderBoxSize: [{ inlineSize: target.clientWidth, blockSize: target.clientHeight }],
        } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: function scrollTo(options: ScrollToOptions | number) {
        if (typeof options === 'number') this.scrollLeft = options;
        else {
          if (options?.left !== undefined) this.scrollLeft = options.left;
          if (options?.top !== undefined) this.scrollTop = options.top;
        }
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
  });

  it('keeps body cells in the grid and activates only eligible rows', () => {
    const onCellActivate = vi.fn<NonNullable<CalendarProps['onCellActivate']>>();
    renderCalendar({ rows, onCellActivate, canActivateRowCells: row => row.id === rows[0].id });

    const grid = screen.getByRole('grid', { name: 'Timeline calendar' });
    const cell = screen.getAllByRole('gridcell')[0];
    const row = cell.closest<HTMLElement>('[role="row"]');

    expect(row).not.toBeNull();
    expect(cell.parentElement).toBe(row);
    expect(grid).toContainElement(row);
    expect(screen.getByRole('columnheader', { name: 'Row' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Zoe Wilson' })).toBeInTheDocument();

    const inactiveRow = screen.getByRole('row', { name: 'Alex Morgan' });
    const inactiveCell = within(inactiveRow).getAllByRole('gridcell')[0];
    expect(inactiveCell).not.toHaveAttribute('tabindex');
    fireEvent.click(inactiveCell);
    fireEvent.click(cell);
    expect(onCellActivate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ row: rows[0] }));
  });

  it('supports controlled row selection and selects an item owning row', () => {
    const onRowSelect = vi.fn<NonNullable<CalendarProps['onRowSelect']>>();
    const onItemClick = vi.fn<NonNullable<CalendarProps['onItemActivate']>>();
    renderCalendar({
      rows,
      records: { 'staff-1': [pointItem('entry-1', '2026-08-09')] },
      selectedRowId: 'staff-2',
      onRowSelect,
      onItemActivate: onItemClick,
    });

    expect(screen.getByRole('button', { name: 'Alex Morgan' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Zoe Wilson' }));
    expect(onRowSelect).toHaveBeenCalledWith(rows[0], 'row');
    onRowSelect.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'entry-1' }));
    expect(onRowSelect).toHaveBeenCalledWith(rows[0], 'item');
    expect(onItemClick).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Alex Morgan' }));
    expect(onRowSelect).toHaveBeenLastCalledWith(rows[1], 'row');
  });

  it('positions one-period and multi-period items through one item layer and getItem contract', () => {
    const getItem = vi.fn<CalendarProps['getItem']>(buildItem);
    const { container } = renderCalendar({
      records: {
        'staff-1': [
          pointItem('hours-1', '2026-08-09'),
          { id: 'task-1', start: '2026-08-10', end: '2026-08-12' },
        ],
      },
      getItem,
    });

    const point = screen.getByText('hours-1').closest<HTMLElement>('.positioned-item');
    const range = screen.getByText('task-1').closest<HTMLElement>('.positioned-item');
    expect(point).toHaveAttribute('data-item-start', '2026-08-09');
    expect(point).toHaveAttribute('data-item-end', '2026-08-09');
    expect(range).toHaveAttribute('data-item-start', '2026-08-10');
    expect(range).toHaveAttribute('data-item-end', '2026-08-12');
    expect(container.querySelector('.item-layer')).toContainElement(point);
    expect(getItem).toHaveBeenCalledWith(pointItem('hours-1', '2026-08-09'), rows[0]);
  });
  it.each([
    [0, 7, false], [-7, 0, false], [-7, -1, true], [1, 7, true],
  ])('disables Today only outside the inclusive range (%s, %s)', (startOffset, endOffset, disabled) => {
    const today = getDate();
    renderCalendar({ dateRange: { start: addDays(today, startOffset), end: addDays(today, endOffset) } });
    const button = screen.getByRole('button', { name: 'Today' });
    if (disabled) expect(button).toBeDisabled();
    else expect(button).toBeEnabled();
  });

  it.each([
    ['2026-08-10', '2026-08-11', true, false],
    ['2026-08-09', '2026-08-09', false, true],
    ['2026-08-01', '2026-08-31', false, false],
  ] as const)('updates Today at midnight across range %s–%s', (start, end, initiallyDisabled, finallyDisabled) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 9, 23, 59, 59));
    const onPeriodsReset = vi.fn<NonNullable<CalendarProps['onPeriodsReset']>>();
    const onPositionChange = vi.fn<NonNullable<CalendarProps['onPositionChange']>>();
    const { container } = renderCalendar({
      dateRange: { start, end }, onPeriodsReset, onPositionChange,
    });
    const button = screen.getByRole('button', { name: 'Today' });
    expect(button).toHaveProperty('disabled', initiallyDisabled);
    const grid = screen.getByRole('grid');
    const initialScroll = grid.scrollLeft;
    if (!initiallyDisabled) expect(container.querySelector('.period.today')).toHaveAttribute('data-period-key', '2026-08-09');

    act(() => vi.advanceTimersByTime(1000));

    expect(button).toHaveProperty('disabled', finallyDisabled);
    if (finallyDisabled) expect(container.querySelector('.period.today')).toBeNull();
    else expect(container.querySelector('.period.today')).toHaveAttribute('data-period-key', '2026-08-10');
    expect(grid.scrollLeft).toBe(initialScroll);
    expect(onPeriodsReset).not.toHaveBeenCalled();

    if (!finallyDisabled) {
      fireEvent.click(button);
      expect(onPositionChange).toHaveBeenLastCalledWith({ date: '2026-08-10', offset: 0 });
    }
  });

  it('rechecks the clock and current bounds if Today is clicked before a delayed midnight timer runs', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 9, 23, 59, 59));
    const { container } = renderCalendar({ dateRange: { start: '2026-08-09', end: '2026-08-09' } });
    const grid = screen.getByRole('grid');
    const scrollTo = vi.spyOn(grid, 'scrollTo');
    vi.setSystemTime(new Date(2026, 7, 10, 8));

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));

    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();
    expect(container.querySelector('.period.today')).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('moves one week per arrow click and stops at the applied range', () => {
    // jsdom reports no content width, which would clamp every scroll back to the first day.
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(27 * PERIOD_WIDTH);
    const onPositionChange = vi.fn<NonNullable<CalendarProps['onPositionChange']>>();
    renderCalendar({ dateRange: { start: '2026-08-05', end: '2026-08-31' }, onPositionChange });
    const previous = screen.getByRole('button', { name: 'Previous' });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPositionChange).toHaveBeenLastCalledWith({ date: '2026-08-16', offset: 0 });
    fireEvent.click(previous);
    expect(onPositionChange).toHaveBeenLastCalledWith({ date: '2026-08-09', offset: 0 });
    fireEvent.click(previous);
    expect(onPositionChange).toHaveBeenLastCalledWith({ date: '2026-08-05', offset: 0 });
  });

  it('moves from the scrolled position rather than the last date navigated to', () => {
    const onPositionChange = vi.fn<NonNullable<CalendarProps['onPositionChange']>>();
    renderCalendar({ dateRange: { start: '2026-08-05', end: '2026-08-31' }, onPositionChange });

    // Ten columns past August 5 is August 15.
    screen.getByRole('grid').scrollLeft = 10 * PERIOD_WIDTH;
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(onPositionChange).toHaveBeenLastCalledWith({ date: '2026-08-22', offset: 0 });
  });

  it('shows the load failure and retries from the calendar', () => {
    const onRetry = vi.fn<NonNullable<CalendarProps['onRetry']>>();
    const { rerender } = renderCalendar({ error: 'Load failed', errorTitle: 'Hours calendar unavailable', onRetry });

    expect(screen.getByText('Hours calendar unavailable')).toBeInTheDocument();
    expect(screen.getByText('Load failed')).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(buildCalendar({ errorTitle: 'Hours calendar unavailable', onRetry }));
    expect(screen.getByRole('grid', { name: 'Timeline calendar' })).toBeInTheDocument();
    expect(screen.queryByText('Hours calendar unavailable')).not.toBeInTheDocument();
  });

  it('updates the corner heading without rendering resource rows again', () => {
    const renderRow = vi.fn(({ row }: { row: TestRow }) => row.name);
    const props = { rows, renderRow };
    const { rerender } = renderCalendar({ ...props, rowHeader: 'Staff' });
    expect(screen.getByRole('columnheader', { name: 'Staff' })).toBeInTheDocument();
    renderRow.mockClear();

    rerender(buildCalendar({ ...props, rowHeader: 'Team' }));

    expect(screen.getByRole('columnheader', { name: 'Team' })).toBeInTheDocument();
    expect(renderRow).not.toHaveBeenCalled();
  });

  it('re-renders only affected rows on item updates and selection changes', () => {
    const allRows: TestRow[] = [...rows, { id: 'staff-3', name: 'Sam Patel' }];
    const rowTwo = [pointItem('task-2', '2026-08-09')];
    const rowThree = [pointItem('task-3', '2026-08-09')];
    const renderRow = vi.fn(({ row }: { row: TestRow }) => row.name);
    const getItem = vi.fn(buildItem);
    const onRowSelectFirst = vi.fn<NonNullable<CalendarProps['onRowSelect']>>();
    const onRowSelectLatest = vi.fn<NonNullable<CalendarProps['onRowSelect']>>();
    const base: Partial<CalendarProps> = {
      rows: allRows, renderRow, getItem,
    };

    const { rerender } = renderCalendar({
      ...base, selectedRowId: 'staff-1', selectedItemId: null,
      records: { 'staff-1': [pointItem('task-1', '2026-08-09')], 'staff-2': rowTwo, 'staff-3': rowThree },
      onRowSelect: (row, source) => onRowSelectFirst(row, source),
    });

    // Updating staff-1 only re-renders staff-1.
    renderRow.mockClear();
    getItem.mockClear();
    const updatedRowOne = [pointItem('task-1', '2026-08-10')];
    rerender(buildCalendar({
      ...base, selectedRowId: 'staff-1', selectedItemId: null,
      records: { 'staff-1': updatedRowOne, 'staff-2': rowTwo, 'staff-3': rowThree },
      onRowSelect: (row, source) => onRowSelectLatest(row, source),
    }));
    expect(renderRow.mock.calls.map(([ctx]) => ctx.row.id)).toEqual(['staff-1']);
    expect(getItem.mock.calls.map(([record]) => record.id)).toEqual(['task-1']);

    // Selecting an item in staff-2 only re-renders staff-2 and rebuilds no items.
    renderRow.mockClear();
    getItem.mockClear();
    rerender(buildCalendar({
      ...base, selectedRowId: 'staff-1', selectedItemId: 'task-2',
      records: { 'staff-1': updatedRowOne, 'staff-2': rowTwo, 'staff-3': rowThree },
      onRowSelect: (row, source) => onRowSelectLatest(row, source),
    }));
    expect(renderRow.mock.calls.map(([ctx]) => ctx.row.id)).toEqual(['staff-2']);
    expect(getItem).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'task-2' })).toHaveClass('selected');
    expect(screen.getByRole('button', { name: 'task-1' })).not.toHaveClass('selected');

    // Moving row selection from staff-1 to staff-2 skips staff-3, yet staff-3 calls the latest handler.
    renderRow.mockClear();
    rerender(buildCalendar({
      ...base, selectedRowId: 'staff-2', selectedItemId: 'task-2',
      records: { 'staff-1': updatedRowOne, 'staff-2': rowTwo, 'staff-3': rowThree },
      onRowSelect: (row, source) => onRowSelectLatest(row, source),
    }));
    expect(renderRow.mock.calls.map(([ctx]) => ctx.row.id)).toEqual(['staff-1', 'staff-2']);

    fireEvent.click(screen.getByRole('button', { name: 'Sam Patel' }));
    expect(onRowSelectFirst).not.toHaveBeenCalled();
    expect(onRowSelectLatest).toHaveBeenCalledWith(allRows[2], 'row');
  });
});

function renderCalendar(overrides: Partial<CalendarProps> = {}) {
  return render(buildCalendar(overrides));
}

function buildCalendar(overrides: Partial<CalendarProps> = {}) {
  return (
    <TimelineCalendar
      rows={[rows[0]]}
      records={{}}
      initialDate="2026-08-09"
      renderRow={({ row }) => row.name}
      getItem={buildItem}
      {...overrides}
    />
  );
}

function buildItem(record: TestItem): CalendarItem {
  return { ...record, ariaLabel: record.id, summary: record.id, detailTitle: record.id, details: [] };
}

function pointItem(id: string, date: string): TestItem {
  return { id, start: date, end: date };
}
