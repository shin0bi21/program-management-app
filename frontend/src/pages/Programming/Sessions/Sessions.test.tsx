import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Modal from '../../../common/components/Modal/Modal';

import type { SavedSessionPreferences } from './hooks/preferences/useSessionPreferences';
import type { SessionReferenceData } from '../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionRosterMember } from '../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import Sessions from './Sessions';
import { getCycleReferences } from '../../../common/features/referenceData/api/referenceData.api';
import { referenceDataKeys } from '../../../common/features/referenceData/hooks/useReferenceData';
import { makeProgramSession } from '../../../tests/factories/session';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { getSessionReferenceData } from './api/sessions.api';
import type SessionCalendar from './components/SessionCalendar/SessionCalendar';
import type SessionTable from './components/SessionTable/SessionTable';
import type SessionAttendanceDashboard from './components/SessionDashboard/SessionAttendanceDashboard/SessionAttendanceDashboard';
import type SessionNotesDashboard from './components/SessionDashboard/SessionNotesDashboard/SessionNotesDashboard';
import type SessionModal from './components/SessionModal/SessionModal';
import type SessionAttendanceModal from './components/SessionAttendanceModal/SessionAttendanceModal';

// Observe the public preferences while retaining the real container's rendering and readiness behavior.
vi.mock('../../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const children = vi.hoisted(() => ({
  calendar: null as ComponentProps<typeof SessionCalendar> | null,
  table: null as ComponentProps<typeof SessionTable> | null,
  attendance: null as ComponentProps<typeof SessionAttendanceDashboard> | null,
  notes: null as ComponentProps<typeof SessionNotesDashboard> | null,
  editor: null as ComponentProps<typeof SessionModal> | null,
  attendanceModal: null as ComponentProps<typeof SessionAttendanceModal> | null,
}));

// Child stubs expose only page inputs and events; their queries and form behavior stay with their owners.
vi.mock('./components/SessionCalendar/SessionCalendar', () => ({
  default: (props: ComponentProps<typeof SessionCalendar>) => {
    children.calendar = props;
    return <div data-testid="sessions-calendar" />;
  },
}));
vi.mock('./components/SessionTable/SessionTable', () => ({
  default: (props: ComponentProps<typeof SessionTable>) => {
    children.table = props;
    return <div data-testid="sessions-table" />;
  },
}));
vi.mock('./components/SessionDashboard/SessionAttendanceDashboard/SessionAttendanceDashboard', () => ({
  default: (props: ComponentProps<typeof SessionAttendanceDashboard>) => {
    children.attendance = props;
    return <div data-testid="session-attendance" />;
  },
}));
vi.mock('./components/SessionDashboard/SessionNotesDashboard/SessionNotesDashboard', () => ({
  default: (props: ComponentProps<typeof SessionNotesDashboard>) => {
    children.notes = props;
    return null;
  },
}));
vi.mock('./components/SessionDashboard/SessionAttachmentsDashboard/SessionAttachmentsDashboard', () => ({
  default: () => null,
}));
vi.mock('./components/SessionModal/SessionModal', () => ({
  default: (props: ComponentProps<typeof SessionModal>) => {
    children.editor = props;
    return <Modal title="Session editor" data={undefined} content={() => null} />;
  },
}));
vi.mock('./components/SessionAttendanceModal/SessionAttendanceModal', () => ({
  default: (props: ComponentProps<typeof SessionAttendanceModal>) => {
    children.attendanceModal = props;
    return props.session ? <div role="dialog" aria-label="Attendance" /> : null;
  },
}));
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));
vi.mock('./api/sessions.api', () => ({ getSessionReferenceData: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('../../../auth/authContext', () => ({ useAuth: () => auth }));
const preferences = vi.hoisted(() => ({
  value: null as Partial<SavedSessionPreferences> | null, getPreference: vi.fn(), setPreference: vi.fn(),
}));
vi.mock('../../../common/features/Preferences/account/api/preferences.api', () => ({
  getPreference: preferences.getPreference, setPreference: preferences.setPreference,
}));

const program: SessionReferenceData['programs'][number] = {
  id: 'program-1', title: 'Soft Skills', description: null, defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00', defaultEndTime: '19:30', nextSessionDate: '2026-07-28', type: 'youth',
  enrollmentRequired: true, minAge: 12, maxAge: 15, categoryIds: ['session', 'planning_prep'],
};
const session = makeProgramSession({ programId: program.id, program: program.title });
const roster: SessionRosterMember[] = [
  { youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
];

describe('Sessions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    Object.assign(children, {
      calendar: null, table: null, attendance: null, notes: null, editor: null, attendanceModal: null,
    });
    auth.permissions = ['read:programs', 'read:sessions', 'write:sessions', 'read:attendance', 'write:attendance'];
    localStorage.setItem('user', JSON.stringify({ id: 'user-1' }));
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'table' }));
    preferences.value = {
      search: '',
      filters: { programIds: [], cycleIds: [], sessionTypes: [], statuses: [] },
    };
    preferences.getPreference.mockImplementation(async () => preferences.value);
    preferences.setPreference.mockImplementation(async (_key: string, value: SavedSessionPreferences) => {
      preferences.value = value;
      return value;
    });
    vi.mocked(getSessionReferenceData).mockResolvedValue({
      programs: [program], sessionTypes: [{ id: 'Regular', name: 'Regular' }, { id: 'Field Trip', name: 'Field Trip' }],
      statuses: [{ id: 'upcoming', name: 'Upcoming' }, { id: 'completed', name: 'Completed' }, { id: 'cancelled', name: 'Cancelled' }],
    });
    vi.mocked(getCycleReferences).mockResolvedValue([
      { id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active' },
      { id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'upcoming' },
    ]);
  });

  // Entry and readiness.
  it('keeps session filters and calendar available with session read permission alone and gates write actions', async () => {
    auth.permissions = ['read:sessions'];
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    renderPage();
    await screen.findByTestId('sessions-calendar');

    act(() => children.calendar!.selection.selectSession(session));

    expect(children.notes?.session).toBe(session);
    expect(screen.queryByTestId('session-attendance')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(children.calendar?.canWrite).toBe(false);
    expect(children.calendar?.dateRange).toEqual({ start: '2026-07-01', end: '2026-12-01' });
  });

  it.each(['empty', 'failed'] as const)('keeps the table available when cycle metadata is %s', async state => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle service unavailable'));
    renderPage();

    expect(await screen.findByText(state === 'empty' ? 'No cycles available.' : 'Unable to load cycles.')).toBeInTheDocument();
    expect(screen.queryByTestId('sessions-calendar')).not.toBeInTheDocument();
    act(() => pagePreferences().setView!('table'));
    expect(await screen.findByTestId('sessions-table')).toBeInTheDocument();
  });

  it('blocks the calendar after cycle refresh fails even with cached dates', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    const { queryClient } = renderPage();
    await screen.findByTestId('sessions-calendar');
    vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle refresh unavailable'));

    await act(async () => queryClient.refetchQueries({ queryKey: referenceDataKeys.cycles }));

    expect(queryClient.getQueryData(referenceDataKeys.cycles)).not.toEqual([]);
    expect(await screen.findByText('Unable to load cycles.')).toBeInTheDocument();
    expect(screen.queryByTestId('sessions-calendar')).not.toBeInTheDocument();
  });

  // Controls and views.
  it('supplies multiple selected cycles to the table and calendar', async () => {
    renderPage();
    await screen.findByTestId('sessions-table');

    act(() => pagePreferences().filters!.apply({ cycleIds: ['cycle-1', 'cycle-2'] }));
    await waitFor(() => expect(children.table?.filters.cycleIds).toEqual(['cycle-1', 'cycle-2']));
    act(() => pagePreferences().setView!('calendar'));

    await screen.findByTestId('sessions-calendar');
    expect(children.calendar?.filters.cycleIds).toEqual(['cycle-1', 'cycle-2']);
  });

  // Selection and coordination.
  it('preserves session and program context when filters are applied and cleared', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    renderPage();
    await screen.findByTestId('sessions-calendar');
    act(() => children.calendar!.selection.selectSession(session));

    act(() => pagePreferences().filters!.apply({ cycleIds: ['cycle-2'] }));
    await waitFor(() => expect(children.calendar?.filters.cycleIds).toEqual(['cycle-2']));
    expect(children.calendar?.selection.selectedProgramId).toBe(program.id);
    expect(screen.getByTestId('location')).toHaveTextContent(`session=${session.id}`);
    expect(children.attendance?.session).toBe(session);

    act(() => pagePreferences().filters!.apply({ cycleIds: [], programIds: [], sessionTypes: [], statuses: [] }));

    await waitFor(() => expect(children.calendar?.filters.cycleIds).toEqual([]));
    expect(children.calendar?.selection.selectedProgramId).toBe(program.id);
    expect(screen.getByTestId('location')).toHaveTextContent(`session=${session.id}`);
    expect(children.attendance?.session).toBe(session);
  });

  // Commands and dialogs.
  it('restores a linked session and opens attendance with its dashboard context', async () => {
    renderPage(`/programming/sessions?session=${session.id}`);
    await screen.findByTestId('sessions-table');
    expect(children.table?.selection.selectedSessionId).toBe(session.id);
    act(() => children.table!.selection.syncSelectedSession(session));

    act(() => children.attendance!.onManage(session, roster));

    expect(screen.getByRole('dialog', { name: 'Attendance' })).toBeInTheDocument();
    expect(children.attendanceModal?.session).toBe(session);
    expect(children.attendanceModal?.roster).toBe(roster);
  });

  it('opens the add-session dialog with optional selected program or calendar cell context', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    renderPage();
    await screen.findByTestId('sessions-calendar');

    act(() => children.calendar!.selection.selectProgram(program));
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('dialog', { name: 'Session editor' })).toBeInTheDocument();
    expect(children.editor?.target).toEqual({ mode: 'add', context: { programId: program.id } });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    act(() => children.calendar!.actions.add({ programId: program.id, date: '2026-07-29' }));
    expect(children.editor?.target).toEqual({
      mode: 'add',
      context: { programId: program.id, date: '2026-07-29' },
    });
  });
});

/** Opens Sessions at the scenario URL with real preferences and isolated queries.
 * @param path - Route including any linked session identity.
 * @example renderPage('/programming/sessions?session=session-1')
 */
function renderPage(path = '/programming/sessions') {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Sessions /><LocationProbe />
    </MemoryRouter>,
  );
}

/** Displays the current route so selection-link changes are observable.
 * Must render inside a router.
 * @example At /programming/sessions?session=session-1, displays that URL.
 */
function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}{location.search}</span>;
}

/** Returns the latest page preferences supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pagePreferences().search?.appliedValue // current domain search text
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}
