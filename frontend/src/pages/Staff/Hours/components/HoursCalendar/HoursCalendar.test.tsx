import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HoursCalendar from './HoursCalendar';

import { buildInitialDayPeriods } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type {
  CalendarPeriod,
  TimelineCalendarProps,
} from '../../../../../common/components/TimelineCalendar/types';
import { deleteHours, setHours } from '../../api/hours.api';
import type { HoursModalProps } from '../HoursModal/HoursModal';
import { getHoursCalendarData } from './api/hoursCalendar.api';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { makeCycle } from '../../../../../tests/factories/cycle';
import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeRecordSelection } from '../../../../../tests/selectionTestUtils';

const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan', writable: false });
const cycles = [
  makeCycle({ startsOn: '2026-08-01', endsOn: '2026-08-10' }),
  makeCycle({ id: 'cycle-3', startsOn: '2026-08-20', endsOn: '2026-08-31' }),
];

type CalendarProps = TimelineCalendarProps<StaffReference, Hours>;
type RenderCalendarOptions = Partial<Pick<ComponentProps<typeof HoursCalendar>, 'staff' | 'dateRange'>> & {
  data?: Hours[];
  staffIds?: string[];
  search?: string;
  filters?: Partial<HoursFilters>;
};
const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));
const hoursModal = vi.hoisted(() => ({ props: null as HoursModalProps | null }));

vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return (
      <div aria-label="Staff hours calendar">
        {props.actions}
        {props.rows.map(item => (
          <div key={item.id}>{props.renderRow({ row: item })}</div>
        ))}
      </div>
    );
  },
}));

// The form and its save belong to HoursModal's own tests.
vi.mock('../HoursModal/HoursModal', () => ({
  default: (props: HoursModalProps) => {
    hoursModal.props = props;
    return null;
  },
}));
vi.mock('./api/hoursCalendar.api', () => ({ getHoursCalendarData: vi.fn() }));
vi.mock('../../api/hours.api', () => ({ deleteHours: vi.fn(), setHours: vi.fn() }));

describe('HoursCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
    hoursModal.props = null;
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
    await waitFor(() => expect(shownHours()).toEqual([item]));
  });

  it('shows only the filtered staff and selects the clicked staff row or entry', () => {
    const { selection } = renderCalendar({ staff: [staffMember, coworker], staffIds: ['staff-1'] });
    const props = calendarState.props!;
    const entry = buildItem();

    expect(props.rows).toEqual([staffMember]);
    expect(props.selectedRowId).toBe('staff-1');
    props.onRowSelect?.(staffMember);
    expect(selection.selectStaff).toHaveBeenCalledWith(staffMember);

    expect(props.selectedItemId).toBe(entry.id);
    props.onItemActivate?.({ row: staffMember, record: entry, item: props.getItem(entry, staffMember) });
    expect(selection.selectRecord).toHaveBeenCalledExactlyOnceWith(entry);
  });

  it('logs hours for the clicked day, only in writable staff rows', async () => {
    const entry = buildItem({ date: '2026-08-10' });
    const { dashboardReloads } = await renderLoadedCalendar(entry);
    const [period] = buildInitialDayPeriods('2026-08-10', 3);
    const saved = buildItem({ id: 'entry-2', date: '2026-08-10' });

    expect(calendarState.props!.canActivateRowCells?.(staffMember)).toBe(true);
    expect(calendarState.props!.canActivateRowCells?.(coworker)).toBe(false);
    act(() => calendarState.props!.onCellActivate!({ row: staffMember, period }));
    expect(hoursModal.props!.context).toEqual({ staffId: staffMember.id, date: period.key });
    act(() => hoursModal.props!.onSaved(saved));

    expect(shownHours()).toEqual([entry, saved]);
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('opens a blank entry from the toolbar, even with no staff to show', () => {
    renderCalendar({ staff: [] });

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));

    expect(hoursModal.props).toEqual({ onSaved: expect.any(Function) });
  });

  it('shows an edited entry, then updates the selection and dashboards', async () => {
    const entry = buildItem({ date: '2026-08-10' });
    const saved = { ...entry, hours: 3 };
    const { selection, dashboardReloads } = await renderLoadedCalendar(entry);

    act(() => calendarState.props!.getItem(entry, staffMember).onEdit!());
    expect(hoursModal.props!.entry).toEqual(entry);
    act(() => hoursModal.props!.onSaved(saved));

    expect(shownHours()).toEqual([saved]);
    expect(selection.updateSelectedRecord).toHaveBeenCalledExactlyOnceWith(saved);
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('drops an entry edited to a date outside the selected cycles', async () => {
    const entry = buildItem({ date: '2026-08-10' });
    await renderLoadedCalendar(entry, { filters: { cycleIds: ['cycle-1', 'cycle-3'] } });

    act(() => calendarState.props!.getItem(entry, staffMember).onEdit!());
    act(() => hoursModal.props!.onSaved({ ...entry, date: '2026-08-11' }));

    expect(shownHours()).toEqual([]);
  });

  it('offers no changes for a read-only entry', () => {
    renderCalendar();

    const readOnlyItem = calendarState.props!.getItem(buildItem({ writable: false }), staffMember);

    expect(readOnlyItem.draggable).toBe(false);
    expect(readOnlyItem.onEdit).toBeUndefined();
    expect(readOnlyItem.onDelete).toBeUndefined();
  });

  it('removes an entry and clears the selection after a confirmed delete', async () => {
    vi.mocked(deleteHours).mockResolvedValue(undefined);
    const entry = buildItem({ date: '2026-08-10' });
    const { selection, dashboardReloads } = await renderLoadedCalendar(entry);

    act(() => calendarState.props!.getItem(entry, staffMember).onDelete!());
    expect(deleteHours).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(shownHours()).toEqual([]));
    expect(deleteHours).toHaveBeenCalledExactlyOnceWith(entry.id);
    expect(selection.removeSelectedRecord).toHaveBeenCalledExactlyOnceWith(entry.id);
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('moves an entry to another day for the same staff member', async () => {
    const entry = buildItem({ date: '2026-08-10' });
    const moved = { ...entry, date: '2026-08-09' };
    vi.mocked(setHours).mockResolvedValue(moved);
    const { dashboardReloads } = await renderLoadedCalendar(entry);
    const drop = buildDrop(entry, moved.date);

    expect(calendarState.props!.getItem(entry, staffMember).draggable).toBe(true);
    expect(calendarState.props!.canItemMove?.(drop)).toBe(true);
    expect(calendarState.props!.canItemMove?.({ ...drop, destinationRow: coworker })).toBe(false);
    await act(async () => calendarState.props!.onItemMove?.(drop));

    expect(setHours).toHaveBeenCalledExactlyOnceWith({
      staffId: entry.staffId, programId: entry.programId, category: entry.category,
      date: moved.date, hours: entry.hours, note: entry.note,
    }, entry.id);
    expect(shownHours()).toEqual([moved]);
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('reports a failed move and leaves the entry as it was', async () => {
    vi.mocked(setHours).mockRejectedValue(new Error('offline'));
    const entry = buildItem({ date: '2026-08-10' });
    const { dashboardReloads } = await renderLoadedCalendar(entry);

    await act(async () => calendarState.props!.onItemMove?.(buildDrop(entry, '2026-08-09')));

    expect(await screen.findByText('Unable to move logged hours.')).toBeInTheDocument();
    expect(shownHours()).toEqual([entry]);
    expect(dashboardReloads()).toEqual([false, false]);
  });
});

/**
 * Mounts the Hours calendar beside a cached summary and edit history to watch for reloads.
 * @example renderCalendar({ search: 'meeting' }) // searched calendar
 */
function renderCalendar({
  data = [],
  staff = [staffMember],
  staffIds = [],
  search = '',
  filters = {},
  dateRange = { start: '2026-08-01', end: '2026-08-31' },
}: RenderCalendarOptions = {}) {
  const selection = { ...makeRecordSelection(buildItem()), selectedStaff: staffMember, selectStaff: vi.fn() };
  vi.mocked(getHoursCalendarData).mockResolvedValue(data);
  const { queryClient } = renderWithQueryClient(
    <HoursCalendar
      queryKey={['hours']}
      staff={staff}
      cycles={cycles}
      filters={{ staffIds, categories: [], programIds: [], cycleIds: ['cycle-1'], search, ...filters }}
      dateRange={dateRange}
      selection={selection}
    />,
  );
  const dashboards = [['hours', 'dashboard'], ['audit', 'hours']];
  for (const queryKey of dashboards) queryClient.setQueryData(queryKey, []);

  return {
    selection,
    dashboardReloads: () => dashboards.map(queryKey => queryClient.getQueryState(queryKey)?.isInvalidated),
  };
}

/** Renders a calendar and waits until it shows the saved entry. */
async function renderLoadedCalendar(entry: Hours, options?: RenderCalendarOptions) {
  const rendered = renderCalendar({ data: [entry], ...options });
  await initializeCalendar(buildInitialDayPeriods('2026-08-10', 3));
  await waitFor(() => expect(shownHours()).toEqual([entry]));
  return rendered;
}

/** Reads the entries in the staff member's row. @example shownHours() // [entry] */
function shownHours() {
  return calendarState.props!.records[staffMember.id] ?? [];
}

/** Describes dropping an entry on another day in the same row. @example buildDrop(entry, '2026-08-09') */
function buildDrop(entry: Hours, date: string) {
  return {
    row: staffMember,
    destinationRow: staffMember,
    record: entry,
    originalRange: { start: entry.date, end: entry.date },
    nextRange: { start: date, end: date },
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
