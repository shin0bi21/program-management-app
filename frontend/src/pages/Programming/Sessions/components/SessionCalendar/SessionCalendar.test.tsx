import type { ComponentProps } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { buildDayPeriod } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getSessionCalendarData } from './api/sessionCalendar.api';
import SessionCalendar from './SessionCalendar';

type CalendarProps = TimelineCalendarProps<Program, Session>;
const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));
vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Sessions calendar" />;
  },
}));
vi.mock('./api/sessionCalendar.api', () => ({ getSessionCalendarData: vi.fn() }));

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
    vi.mocked(getSessionCalendarData).mockResolvedValue([session]);
  });

  it('loads applied filters with bounds and groups saved-date placements by program', async () => {
    const filters: SessionFilters = {
      programIds: ['program-1', 'program-2'], cycleIds: ['cycle-1'],
      sessionTypes: ['Regular'], statuses: ['upcoming'], search: 'Communication',
    };
    const dateRange = { start: '2026-08-01', end: '2026-08-31' };
    const otherSession = makeProgramSession({ id: 'session-2', programId: 'program-2' });
    vi.mocked(getSessionCalendarData).mockResolvedValue([session, otherSession]);
    renderCalendar(filters, { dateRange });
    act(() => calendarState.props!.onInitialPeriods!([period]));

    expect(calendarState.props?.dateRange).toEqual(dateRange);
    expect(calendarState.props?.errorTitle).toBe('Sessions calendar unavailable');
    await waitFor(() => expect(getSessionCalendarData).toHaveBeenCalledWith(
      filters,
      { start: expect.any(String), end: expect.any(String) },
      { signal: expect.any(AbortSignal) },
    ));
    await waitFor(() => expect(calendarState.props!.records).toEqual({
      'program-1': [session], 'program-2': [otherSession],
    }));
    expect(buildSessionItem()).toMatchObject({ id: session.id, start: '2026-08-10', end: '2026-08-10' });
  });

  it('omits write actions for a read-only consumer', () => {
    renderCalendar({}, { canWrite: false });
    const item = buildSessionItem();
    const calendar = calendarState.props!;
    expect(calendar.onCellActivate).toBeUndefined();
    expect(item.draggable).toBe(false);
    expect(item.onEdit).toBeUndefined();
    expect(item.onDelete).toBeUndefined();
  });

  it('shows only the filtered programs and selects the clicked program or session', () => {
    const { selection } = renderCalendar({ programIds: ['program-1'] });
    const calendar = calendarState.props!;

    expect(calendar.rows).toEqual([programs[0]]);
    expect(calendar.selectedRowId).toBe('program-1');
    expect(calendar.selectedItemId).toBe(session.id);
    calendar.onRowSelect!(programs[0]);
    calendar.onItemActivate!({ row: programs[0], record: session, item: buildSessionItem() });
    expect(selection.selectProgram).toHaveBeenCalledWith(programs[0]);
    expect(selection.selectSession).toHaveBeenCalledWith(session);
  });

  it('adds a session for the clicked program and day', () => {
    const { actions } = renderCalendar();

    calendarState.props!.onCellActivate!({ row: programs[0], period });

    expect(actions.add).toHaveBeenCalledWith({ programId: 'program-1', date: period.key });
  });

  it('edits and deletes the clicked session', () => {
    const { actions } = renderCalendar();
    const item = buildSessionItem();

    item.onEdit!();
    item.onDelete!();

    expect(actions.edit).toHaveBeenCalledWith(session);
    expect(actions.delete).toHaveBeenCalledWith(session);
  });

  it('allows cancelled sessions to move within the same program', async () => {
    const cancelled = makeProgramSession({ status: 'cancelled', statusLabel: 'Cancelled', cancelledAt: '2026-08-08T00:00:00Z' });
    vi.mocked(getSessionCalendarData).mockResolvedValue([cancelled]);
    const rendered = renderCalendar();
    act(() => calendarState.props!.onInitialPeriods!([period]));
    await waitFor(() => expect(calendarState.props!.records['program-1']).toEqual([cancelled]));
    const calendar = calendarState.props!;
    const item = calendar.getItem(cancelled, programs[0]);
    expect(item.draggable).toBe(true);
    expect(item.resizable).toBeUndefined();
    const drop = { row: programs[0], destinationRow: programs[0], record: cancelled,
      originalRange: { start: item.start, end: item.end }, nextRange: { start: '2026-08-09', end: '2026-08-09' } };
    expect(calendar.canItemMove!(drop)).toBe(true);
    expect(calendar.canItemMove!({ ...drop, destinationRow: programs[1] })).toBe(false);
    await act(async () => { await calendar.onItemMove!(drop); });
    expect(rendered.actions.move).toHaveBeenCalledWith(cancelled, '2026-08-09');
  });

  it('updates its sessions after saves and deletes, dropping those outside the selected cycles', async () => {
    const { calendarCacheRef, unmount } = renderCalendar({ cycleIds: ['cycle-1'] });
    act(() => calendarState.props!.onInitialPeriods!([period]));
    await waitFor(() => expect(calendarState.props!.records['program-1']).toEqual([session]));

    act(() => calendarCacheRef.current!.upsert(makeProgramSession({ date: '2026-08-21' })));
    await waitFor(() => expect(calendarState.props!.records['program-1'] ?? []).toEqual([]));

    const saved = makeProgramSession({ title: 'Authoritative edit', date: '2026-08-20', cycleId: 'cycle-2' });
    act(() => calendarCacheRef.current!.upsert(saved));
    await waitFor(() => expect(calendarState.props!.records['program-1']).toEqual([saved]));

    act(() => calendarCacheRef.current!.remove(saved));
    await waitFor(() => expect(calendarState.props!.records['program-1'] ?? []).toEqual([]));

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
  };
  const calendarCacheRef: ComponentProps<typeof SessionCalendar>['calendarCacheRef'] = { current: null };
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
 * Builds the session's item using the calendar's production callback.
 * @example buildSessionItem().summary // the session title
 */
function buildSessionItem() {
  return calendarState.props!.getItem(session, programs[0]);
}
