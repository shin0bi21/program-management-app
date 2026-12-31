import type { ComponentProps } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HoursCalendar from './HoursCalendar';

import { buildInitialDayPeriods } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type {
  CalendarPeriod,
  TimelineCalendarProps,
} from '../../../../../common/components/TimelineCalendar/types';
import {
  getHoursCalendarData,
} from './api/hoursCalendar.api';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';

type HoursCalendarActions = ComponentProps<typeof HoursCalendar>['actions'];
type HoursCalendarSelection = ComponentProps<typeof HoursCalendar>['selection'];

const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan', writable: false });
const cycles = [
  { id: 'cycle-1', title: 'Early August', startsOn: '2026-08-01', endsOn: '2026-08-10', status: 'completed' as const },
  { id: 'cycle-3', title: 'Late August', startsOn: '2026-08-20', endsOn: '2026-08-31', status: 'completed' as const },
];

type CalendarProps = TimelineCalendarProps<StaffReference, Hours>;
const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));

vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return (
      <div aria-label="Staff hours calendar">
        {props.rows.map(item => (
          <div key={item.id}>{props.renderRow({ row: item })}</div>
        ))}
      </div>
    );
  },
}));

vi.mock('./api/hoursCalendar.api', () => ({
  getHoursCalendarData: vi.fn(),
}));

describe('HoursCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
  });

  it('loads the initialized range with all page filters and adapts the returned records for display', async () => {
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    const item = buildItem({ date: periods[1].key });
    renderCalendar({
      data: [item],
      search: 'workshop',
      filters: { staffIds: ['staff-1'], categories: ['session'], programIds: ['program-1'] },
      dateRange: { start: '2026-08-01', end: '2026-08-31' },
    });

    await initializeCalendar(periods);

    expect(calendarState.props?.dateRange).toEqual({ start: '2026-08-01', end: '2026-08-31' });
    expect(calendarState.props?.errorTitle).toBe('Hours calendar unavailable');
    expect(getHoursCalendarData).toHaveBeenCalledWith({
      staffIds: ['staff-1'], categories: ['session'], programIds: ['program-1'],
      cycleIds: ['cycle-1'], search: 'workshop',
    }, {
      start: expect.any(String),
      end: expect.any(String),
    }, { signal: expect.any(AbortSignal) });
    await waitFor(() => expect(calendarState.props?.records).toEqual({ 'staff-1': [item] }));
  });

  it('disables dragging, logging, editing, and deleting in read-only mode', () => {
    renderCalendar({ canWrite: false });
    const props = calendarState.props!;
    const item = props.getItem(buildItem(), staffMember);

    expect(props.onCellActivate).toBeUndefined();
    expect(item.draggable).toBe(false);
    expect(item.onEdit).toBeUndefined();
    expect(item.onDelete).toBeUndefined();
  });

  it('shows only the filtered staff and selects the clicked staff row', () => {
    const { onStaffSelect } = renderCalendar({ staff: [staffMember, coworker], staffIds: ['staff-1'] });
    const props = calendarState.props!;

    expect(props.rows).toEqual([staffMember]);
    expect(props.selectedRowId).toBe('staff-1');
    props.onRowSelect?.(staffMember);
    expect(onStaffSelect).toHaveBeenCalledWith('staff-1');
  });

  it('logs hours for the clicked day only in writable staff rows', () => {
    const { onAdd } = renderCalendar({ staff: [staffMember, coworker] });
    const props = calendarState.props!;
    const [period] = buildInitialDayPeriods('2026-08-10', 3);

    expect(props.canActivateRowCells?.(staffMember)).toBe(true);
    expect(props.canActivateRowCells?.(coworker)).toBe(false);
    props.onCellActivate?.({ row: staffMember, period });
    expect(onAdd).toHaveBeenCalledWith({ staffId: 'staff-1', date: period.key });
  });

  it('edits and deletes only writable entries', () => {
    const { onEdit, onDelete } = renderCalendar();
    const props = calendarState.props!;
    const entry = buildItem();
    const item = props.getItem(entry, staffMember);

    item.onEdit!();
    item.onDelete!();
    expect(onEdit).toHaveBeenCalledWith(entry);
    expect(onDelete).toHaveBeenCalledWith(entry);

    const readOnlyItem = props.getItem({ ...entry, writable: false }, staffMember);
    expect(readOnlyItem.draggable).toBe(false);
    expect(readOnlyItem.onEdit).toBeUndefined();
    expect(readOnlyItem.onDelete).toBeUndefined();
  });

  it('moves an entry to another day for the same staff member', async () => {
    const { onMove } = renderCalendar();
    const props = calendarState.props!;
    const entry = buildItem({ date: '2026-08-10' });
    const drop = {
      row: staffMember,
      destinationRow: staffMember,
      record: entry,
      originalRange: { start: '2026-08-10', end: '2026-08-10' },
      nextRange: { start: '2026-08-11', end: '2026-08-11' },
    };

    expect(props.getItem(entry, staffMember).draggable).toBe(true);
    expect(props.canItemMove?.(drop)).toBe(true);
    expect(props.canItemMove?.({ ...drop, destinationRow: coworker })).toBe(false);
    await act(async () => props.onItemMove?.(drop));
    expect(onMove).toHaveBeenCalledWith(entry, '2026-08-11');
  });

  it('updates its entries after saves and deletes, dropping those outside the selected cycles', () => {
    const { calendarCacheRef, unmount } = renderCalendar({ filters: { cycleIds: ['cycle-1', 'cycle-3'] } });
    const entry = buildItem({ date: '2026-08-10' });

    act(() => calendarCacheRef.current!.upsert(entry));
    expect(calendarState.props!.records).toEqual({ 'staff-1': [entry] });

    act(() => calendarCacheRef.current!.upsert({ ...entry, date: '2026-08-11' }));
    expect(calendarState.props!.records['staff-1'] ?? []).toEqual([]);

    act(() => calendarCacheRef.current!.upsert(entry));
    act(() => calendarCacheRef.current!.remove(entry));
    expect(calendarState.props!.records['staff-1'] ?? []).toEqual([]);

    unmount();
    expect(calendarCacheRef.current).toBeNull();
  });
});

/**
 * Mounts the Hours calendar with domain filters, staff, and command spies.
 * @example renderCalendar({ canWrite: false }) // read-only calendar and its callbacks
 */
function renderCalendar({
  data = [],
  staff = [staffMember],
  staffIds = [],
  search = '',
  filters = {},
  dateRange = { start: '2026-08-01', end: '2026-08-31' },
  canWrite = true,
}: {
  data?: Hours[];
  staff?: StaffReference[];
  staffIds?: string[];
  search?: string;
  filters?: Partial<HoursFilters>;
  dateRange?: ComponentProps<typeof HoursCalendar>['dateRange'];
  canWrite?: boolean;
} = {}) {
  const onAdd = vi.fn<HoursCalendarActions['add']>();
  const onEdit = vi.fn<HoursCalendarActions['edit']>();
  const onDelete = vi.fn<HoursCalendarActions['delete']>();
  const onMove = vi.fn<HoursCalendarActions['move']>().mockResolvedValue(undefined);
  const onStaffSelect = vi.fn<HoursCalendarSelection['selectStaff']>();
  vi.mocked(getHoursCalendarData).mockResolvedValue(data);
  const calendarCacheRef: ComponentProps<typeof HoursCalendar>['calendarCacheRef'] = { current: null };
  const result = render(
    <HoursCalendar
      staff={staff}
      cycles={cycles}
      filters={{ staffIds, categories: [], programIds: [], cycleIds: ['cycle-1'], search, ...filters }}
      dateRange={dateRange}
      canWrite={canWrite}
      actions={{
        add: onAdd,
        edit: onEdit,
        delete: onDelete,
        move: onMove,
      }}
      calendarCacheRef={calendarCacheRef}
      selection={{ selectedStaff: staffMember, selectStaff: onStaffSelect }}
    />,
  );
  return {
    ...result,
    calendarCacheRef,
    onAdd,
    onEdit,
    onDelete,
    onStaffSelect,
    onMove,
  };
}

/**
 * Builds a complete regular-hours row with scenario-specific values.
 * @example buildItem({ hours: 3 }) // regular entry with three hours
 */
function buildItem(overrides: Partial<Hours> = {}): Hours {
  return makeHoursItem({
    id: 'entry-1',
    programId: 'program-1',
    program: 'Soft Skills',
    category: 'session',
    categoryLabel: 'Session',
    hours: 2,
    note: 'Workshop',
    ...overrides,
  });
}

/**
 * Supplies the initial visible periods and waits for the domain range request.
 * @example await initializeCalendar(periods) // request inputs are ready to inspect
 */
async function initializeCalendar(periods: CalendarPeriod[]) {
  act(() => calendarState.props?.onInitialPeriods?.(periods));
  await waitFor(() => expect(getHoursCalendarData).toHaveBeenCalled());
}
