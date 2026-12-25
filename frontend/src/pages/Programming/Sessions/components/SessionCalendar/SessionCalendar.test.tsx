import type { MutableRefObject, ReactElement } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeItemCalendarProps } from '../../../../../tests/factories/calendarItem';
import { makeProgramSession } from '../../../../../tests/factories/session';
import { buildDayPeriod } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionCalendarCache } from '../../types';
import { getSessionsCalendarData } from './api/sessionCalendar.api';
import SessionCalendar from './SessionCalendar';
import type SessionItem from './SessionItem/SessionItem';

type CalendarProps = TimelineCalendarProps<Program, Session>;
const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));
vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Sessions calendar" />;
  },
}));
vi.mock('./api/sessionCalendar.api', () => ({ getSessionsCalendarData: vi.fn() }));

const programs: Program[] = [
  { id: 'program-1', title: 'Future Ready', enrollmentRequired: true, minAge: null, maxAge: null, defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth' },
  { id: 'program-2', title: 'Job Readiness', enrollmentRequired: false, minAge: null, maxAge: null, defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth' },
];
const session = makeProgramSession();
const cycles: CycleReference[] = [
  { id: 'cycle-1', title: 'Summer', startsOn: '2026-08-01', endsOn: '2026-08-20', status: 'active' },
];
const period = buildDayPeriod('2026-08-10');
const defaultFilters: SessionFilters = {
  programIds: [],
  cycleIds: [],
  sessionTypes: [],
  statuses: [],
  search: '',
};

describe('SessionCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
    vi.mocked(getSessionsCalendarData).mockResolvedValue([session]);
  });

  it('loads applied filters with bounds and groups saved-date placements by program', async () => {
    const filters: SessionFilters = {
      programIds: ['program-1', 'program-2'], cycleIds: ['cycle-1'],
      sessionTypes: ['Regular'], statuses: ['upcoming'], search: 'Communication',
    };
    const dateRange = { start: '2026-08-01', end: '2026-08-31' };
    const otherSession = makeProgramSession({ id: 'session-2', programId: 'program-2' });
    vi.mocked(getSessionsCalendarData).mockResolvedValue([session, otherSession]);
    renderCalendar(filters, { dateRange });
    act(() => calendarState.props!.onInitialPeriods!([period]));

    expect(calendarState.props?.dateRange).toEqual(dateRange);
    expect(calendarState.props?.errorTitle).toBe('Sessions calendar unavailable');
    await waitFor(() => expect(getSessionsCalendarData).toHaveBeenCalledWith(
      { filters, dateRange },
      { start: expect.any(String), end: expect.any(String) },
      { signal: expect.any(AbortSignal) },
    ));
    await waitFor(() => expect(calendarState.props!.items).toEqual({
      'program-1': [session], 'program-2': [otherSession],
    }));
    expect(calendarState.props!.getItemRange(session)).toEqual({ start: '2026-08-10', end: '2026-08-10' });
  });

  it('keeps selected program rows and connects program/session selection and edit/delete actions', () => {
    const rendered = renderCalendar({ programIds: ['program-1'] });
    const calendar = calendarState.props!;
    const item = buildSessionItem();

    expect(calendar.rows).toEqual([programs[0]]);
    calendar.onCellActivate!({ row: programs[0], rowIndex: 0, period, items: [] });
    expect(rendered.actions.add).toHaveBeenCalledWith({ programId: programs[0].id, date: period.key });
    calendar.onRowSelect!(programs[0]);
    calendar.onItemActivate!({ row: programs[0], data: session, range: calendar.getItemRange(session) });
    item.props.onEdit!();
    item.props.onDelete!();

    expect(rendered.selection.selectProgram).toHaveBeenCalledWith(programs[0]);
    expect(rendered.selection.selectSession).toHaveBeenCalledWith(session);
    expect(rendered.actions.edit).toHaveBeenCalledWith(session);
    expect(rendered.actions.delete).toHaveBeenCalledWith(session);
  });

  it('omits write actions for a read-only consumer', () => {
    renderCalendar({}, { canWrite: false });
    const item = buildSessionItem();
    const calendar = calendarState.props!;
    const context = { row: programs[0], data: session, range: calendar.getItemRange(session) };
    expect(calendar.onCellActivate).toBeUndefined();
    expect(calendar.onItemMove).toBeUndefined();
    expect(calendar.getItemCapabilities!(context).draggable).toBe(false);
    expect(item.props.onEdit).toBeUndefined();
    expect(item.props.onDelete).toBeUndefined();
  });

  it('allows cancelled sessions to move within the same program', async () => {
    const cancelled = makeProgramSession({ status: 'cancelled', statusLabel: 'Cancelled', cancelledAt: '2026-08-08T00:00:00Z' });
    vi.mocked(getSessionsCalendarData).mockResolvedValue([cancelled]);
    const rendered = renderCalendar();
    act(() => calendarState.props!.onInitialPeriods!([period]));
    await waitFor(() => expect(calendarState.props!.items['program-1']).toEqual([cancelled]));
    const calendar = calendarState.props!;
    const context = { row: programs[0], data: cancelled, range: calendar.getItemRange(cancelled) };
    expect(calendar.getItemCapabilities!(context)).toEqual({ draggable: true, resizable: false });
    const drop = { row: programs[0], destinationRow: programs[0], item: cancelled,
      originalRange: context.range, nextRange: { start: '2026-08-09', end: '2026-08-09' } };
    expect(calendar.canItemMove!(drop)).toBe(true);
    expect(calendar.canItemMove!({ ...drop, destinationRow: programs[1] })).toBe(false);
    await act(async () => { await calendar.onItemMove!(drop); });
    expect(rendered.actions.move).toHaveBeenCalledWith(cancelled, '2026-08-09');
  });

  it('reconciles saved rows against the selected cycle dates', async () => {
    const { calendarCacheRef, unmount } = renderCalendar({ cycleIds: ['cycle-1'] });
    act(() => calendarState.props!.onInitialPeriods!([period]));
    await waitFor(() => expect(calendarState.props!.items['program-1']).toEqual([session]));

    act(() => calendarCacheRef.current!.upsert(makeProgramSession({ date: '2026-08-21' })));
    await waitFor(() => expect(calendarState.props!.items['program-1'] ?? []).toEqual([]));

    const saved = makeProgramSession({ title: 'Authoritative edit', date: '2026-08-20', cycleId: 'cycle-2' });
    act(() => calendarCacheRef.current!.upsert(saved));
    await waitFor(() => expect(calendarState.props!.items['program-1']).toEqual([saved]));

    act(() => calendarCacheRef.current!.remove(saved.id));
    await waitFor(() => expect(calendarState.props!.items['program-1'] ?? []).toEqual([]));

    unmount();
    expect(calendarCacheRef.current).toBeNull();
  });
});

/**
 * Mounts the session calendar with domain filters and optional write actions.
 * @example renderCalendar({ programIds: ['program-1'] }, { canWrite: false }) // read-only filtered calendar
 */
function renderCalendar(
  filters: Partial<SessionFilters> = {},
  { canWrite = true, dateRange = { start: '2026-08-01', end: '2026-08-31' } }: { canWrite?: boolean; dateRange?: DateRange } = {},
) {
  const actions = {
    add: vi.fn(),
    edit: vi.fn(),
    delete: vi.fn(),
    move: vi.fn().mockResolvedValue(null),
  };
  const selection = {
    selectedProgramId: programs[0].id,
    selectedSessionId: session.id,
    selectProgram: vi.fn(),
    selectSession: vi.fn(),
    syncSelectedSession: vi.fn(),
  };
  const calendarCacheRef: MutableRefObject<SessionCalendarCache | null> = { current: null };
  const rendered = render(<SessionCalendar
    calendarCacheRef={calendarCacheRef}
    filters={{ ...defaultFilters, ...filters }}
    dateRange={dateRange}
    programs={programs}
    cycles={cycles}
    canWrite={canWrite}
    actions={actions}
    selection={selection}
  />);
  return { ...rendered, actions, selection, calendarCacheRef };
}

/**
 * Builds the selected session's item using the calendar's production callback.
 * @example buildSessionItem().props.selected // true for the selected fixture
 */
function buildSessionItem(): ReactElement<Parameters<typeof SessionItem>[0]> {
  return calendarState.props!.buildItem({
    row: programs[0], data: session,
    range: { start: '2026-08-10', end: '2026-08-10' },
    calendar: makeItemCalendarProps({ row: programs[0], data: session, range: { start: '2026-08-10', end: '2026-08-10' } }),
    visibleStart: period, visibleEnd: period,
  }) as ReactElement<Parameters<typeof SessionItem>[0]>;
}
