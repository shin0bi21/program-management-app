import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeCycle } from '../../../../../tests/factories/cycle';
import { makeProgram } from '../../../../../tests/factories/program';
import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { buildDayPeriod } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { deleteSession, setSession } from '../../api/sessions.api';
import type { SessionModalProps } from '../SessionModal/SessionModal';
import { getSessionCalendarData } from './api/sessionCalendar.api';
import SessionCalendar from './SessionCalendar';

type CalendarProps = TimelineCalendarProps<Program, Session>;
const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));
const sessionModal = vi.hoisted(() => ({ props: null as SessionModalProps | null }));
vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Sessions calendar">{props.actions}</div>;
  },
}));
// The form and its save belong to SessionModal's own tests.
vi.mock('../SessionModal/SessionModal', () => ({
  default: (props: SessionModalProps) => {
    sessionModal.props = props;
    return null;
  },
}));
vi.mock('./api/sessionCalendar.api', () => ({ getSessionCalendarData: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({ deleteSession: vi.fn(), setSession: vi.fn() }));

const programs = [makeProgram(), makeProgram({ id: 'program-2', title: 'Job Readiness' })];
const session = makeProgramSession();
const cycles = [makeCycle({ startsOn: '2026-08-01', endsOn: '2026-08-20' })];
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
    sessionModal.props = null;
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
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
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

  it('starts a new session for the clicked program and day', () => {
    renderCalendar();

    act(() => calendarState.props!.onCellActivate!({ row: programs[1], period }));
    expect(sessionModal.props!.context).toEqual({ programId: 'program-2', date: period.key });
  });

  it('starts a new session in the selected program from the toolbar', () => {
    renderCalendar();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(sessionModal.props!.context).toEqual({ programId: 'program-1' });
  });

  it('reloads the calendar after a session is added', async () => {
    await renderLoadedCalendar();
    const added = makeProgramSession({ id: 'session-2' });
    vi.mocked(getSessionCalendarData).mockClear();
    vi.mocked(getSessionCalendarData).mockResolvedValue([session, added]);

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    act(() => sessionModal.props!.onSaved(added));

    await waitFor(() => expect(shownSessions()).toEqual([session, added]));
    expect(getSessionCalendarData).toHaveBeenCalled();
  });

  it('shows an edited session and updates the selection', async () => {
    const saved = { ...session, title: 'Authoritative edit' };
    const { selection, rosterReloads } = await renderLoadedCalendar();

    act(() => buildSessionItem().onEdit!());
    expect(sessionModal.props!.session).toEqual(session);
    act(() => sessionModal.props!.onSaved(saved));

    expect(shownSessions()).toEqual([saved]);
    expect(selection.syncSelectedSession).toHaveBeenCalledExactlyOnceWith(saved);
    expect(rosterReloads()).toBe(false);
  });

  it.each([
    { date: '2026-08-20', shown: true },
    { date: '2026-08-21', shown: false },
  ])('keeps a session edited to $date only inside the selected cycles', async ({ date, shown }) => {
    const saved = { ...session, date };
    await renderLoadedCalendar({ cycleIds: ['cycle-1'] });

    act(() => buildSessionItem().onEdit!());
    act(() => sessionModal.props!.onSaved(saved));

    expect(shownSessions()).toEqual(shown ? [saved] : []);
  });

  it('removes a session and clears its selection after a confirmed delete', async () => {
    vi.mocked(deleteSession).mockResolvedValue(undefined);
    const { selection } = await renderLoadedCalendar();

    act(() => buildSessionItem().onDelete!());
    expect(deleteSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(shownSessions()).toEqual([]));
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith(session.id);
    expect(selection.removeSelectedSession).toHaveBeenCalledExactlyOnceWith(session.id);
  });

  it('moves a session, even a cancelled one, within its program and reloads its roster', async () => {
    const cancelled = makeProgramSession({ status: 'cancelled', statusLabel: 'Cancelled', cancelledAt: '2026-08-08T00:00:00Z' });
    const moved = { ...cancelled, date: '2026-08-09' };
    vi.mocked(getSessionCalendarData).mockResolvedValue([cancelled]);
    vi.mocked(setSession).mockResolvedValue(moved);
    const { selection, rosterReloads } = await renderLoadedCalendar();
    const item = calendarState.props!.getItem(cancelled, programs[0]);
    const drop = buildDrop(cancelled, moved.date);

    expect(item.draggable).toBe(true);
    expect(item.resizable).toBeUndefined();
    expect(calendarState.props!.canItemMove!(drop)).toBe(true);
    expect(calendarState.props!.canItemMove!({ ...drop, destinationRow: programs[1] })).toBe(false);
    await act(async () => calendarState.props!.onItemMove!(drop));

    expect(setSession).toHaveBeenCalledExactlyOnceWith({
      programId: cancelled.programId, sessionType: cancelled.sessionType, title: cancelled.title, date: moved.date,
      startTime: cancelled.startTime, endTime: cancelled.endTime, description: cancelled.description,
    }, cancelled.id);
    expect(shownSessions()).toEqual([moved]);
    expect(selection.syncSelectedSession).toHaveBeenCalledExactlyOnceWith(moved);
    expect(rosterReloads()).toBe(true);
  });

  it('reports a failed move and leaves the session and selection as they were', async () => {
    vi.mocked(setSession).mockRejectedValue(new Error('Session has already started'));
    const { selection } = await renderLoadedCalendar();

    await act(async () => calendarState.props!.onItemMove!(buildDrop(session, '2026-08-09')));

    expect(await screen.findByText('Session has already started')).toBeInTheDocument();
    expect(shownSessions()).toEqual([session]);
    expect(selection.syncSelectedSession).not.toHaveBeenCalled();
  });
});

/**
 * Mounts the session calendar beside a cached roster to watch for reloads.
 * @example renderCalendar({ programIds: ['program-1'] }, { canWrite: false }) // read-only filtered calendar
 */
function renderCalendar(
  filters: Partial<SessionFilters> = {},
  { canWrite = true, dateRange = { start: '2026-08-01', end: '2026-08-31' } }: { canWrite?: boolean; dateRange?: DateRange } = {},
) {
  const selection = {
    selectedProgramId: programs[0].id,
    selectedSessionId: session.id,
    selectProgram: vi.fn(),
    selectSession: vi.fn(),
    syncSelectedSession: vi.fn(),
    removeSelectedSession: vi.fn(),
  };
  const { queryClient } = renderWithQueryClient(<SessionCalendar
    queryKey={['sessions']}
    filters={{ ...defaultFilters, ...filters }}
    dateRange={dateRange}
    programs={programs}
    cycles={cycles}
    canWrite={canWrite}
    selection={selection}
  />);
  queryClient.setQueryData(['sessions', session.id, 'roster'], []);

  return {
    selection,
    rosterReloads: () => queryClient.getQueryState(['sessions', session.id, 'roster'])?.isInvalidated,
  };
}

/** Renders a calendar and waits until it shows its session. */
async function renderLoadedCalendar(filters?: Partial<SessionFilters>) {
  const rendered = renderCalendar(filters);
  act(() => calendarState.props!.onInitialPeriods!([period]));
  await waitFor(() => expect(shownSessions()).toHaveLength(1));
  return rendered;
}

/** Reads the sessions in the first program's row. @example shownSessions() // [session] */
function shownSessions() {
  return calendarState.props!.records[programs[0].id] ?? [];
}

/** Describes dropping a session on another day in its program. @example buildDrop(session, '2026-08-09') */
function buildDrop(record: Session, date: string) {
  return {
    row: programs[0],
    destinationRow: programs[0],
    record,
    originalRange: { start: record.date, end: record.date },
    nextRange: { start: date, end: date },
  };
}

/**
 * Builds the session's item using the calendar's production callback.
 * @example buildSessionItem().summary // the session title
 */
function buildSessionItem() {
  return calendarState.props!.getItem(session, programs[0]);
}
