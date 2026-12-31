import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import type { SavedSessionPreferences } from './hooks/preferences/useSessionPreferences';
import type { SessionReferenceData } from '../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionRosterMember } from '../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import Sessions from './Sessions';
import { getCycleReferences } from '../../../common/features/referenceData/api/referenceData.api';
import { referenceDataKeys } from '../../../common/features/referenceData/hooks/useReferenceData';
import { makeProgramSession } from '../../../tests/factories/session';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { getSessionReferenceData, setSession } from './api/sessions.api';
import type SessionCalendar from './components/SessionCalendar/SessionCalendar';
import type SessionTable from './components/SessionTable/SessionTable';
import type SessionAttendanceDashboard from './components/SessionDashboard/SessionAttendanceDashboard/SessionAttendanceDashboard';
import type SessionNotesDashboard from './components/SessionDashboard/SessionNotesDashboard/SessionNotesDashboard';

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
}));

// Child stubs expose only page inputs and events; their queries stay with their owners.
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
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));
vi.mock('./api/sessions.api', () => ({ getSessionReferenceData: vi.fn(), setSession: vi.fn(), deleteSession: vi.fn() }));
const auth = vi.hoisted(() => ({ user: { id: 'user-1' }, permissions: [] as string[] }));
vi.mock('../../../auth/session', () => ({ useAuth: () => auth }));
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
      calendar: null, table: null, attendance: null, notes: null,
    });
    auth.permissions = ['read:programs', 'read:sessions', 'write:sessions', 'read:attendance', 'write:attendance'];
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

  it.each(['empty', 'failed'] as const)('keeps both views available when cycle metadata is %s', async state => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle service unavailable'));
    renderPage();

    await waitFor(() => expect(children.calendar?.ready).toBe(true));
    expect(children.calendar?.dateRange).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load cycles.');
    act(() => pagePreferences().setView!('table'));
    expect(await screen.findByTestId('sessions-table')).toBeInTheDocument();
  });

  it('keeps the calendar on its loaded dates after a cycle refresh fails', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    const { queryClient } = renderPage();
    await screen.findByTestId('sessions-calendar');
    vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle refresh unavailable'));

    await act(async () => queryClient.refetchQueries({ queryKey: referenceDataKeys.cycles }));

    expect(await screen.findByText('Unable to load cycles.')).toBeInTheDocument();
    expect(children.calendar?.dateRange).toEqual({ start: '2026-07-01', end: '2026-12-01' });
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
    expect(children.calendar?.selection.selectedSessionId).toBe(session.id);
    expect(children.attendance?.session).toBe(session);

    act(() => pagePreferences().filters!.apply({ cycleIds: [], programIds: [], sessionTypes: [], statuses: [] }));

    await waitFor(() => expect(children.calendar?.filters.cycleIds).toEqual([]));
    expect(children.calendar?.selection.selectedProgramId).toBe(program.id);
    expect(children.calendar?.selection.selectedSessionId).toBe(session.id);
    expect(children.attendance?.session).toBe(session);
  });

  // Commands and dialogs.
  it('selects a session from the table and opens attendance with its dashboard context', async () => {
    renderPage();
    await screen.findByTestId('sessions-table');
    act(() => children.table!.selection.selectSession(session));
    expect(children.table?.selection.selectedSessionId).toBe(session.id);

    act(() => children.attendance!.onManage(session, roster));

    expect(screen.getByRole('dialog', { name: 'Attendance' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Attendance for Maya Thompson' })).toBeInTheDocument();
  });

  it('opens the add-session dialog with optional selected program or calendar cell context', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    renderPage();
    await screen.findByTestId('sessions-calendar');

    act(() => children.calendar!.selection.selectProgram(program));
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(await screen.findByRole('combobox', { name: 'Program' })).toHaveValue(program.title);
    expect(screen.getByLabelText('Session Date')).toHaveValue(program.nextSessionDate);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    act(() => children.calendar!.actions.add({ programId: program.id, date: '2026-07-29' }));
    expect(await screen.findByRole('combobox', { name: 'Program' })).toHaveValue(program.title);
    expect(screen.getByLabelText('Session Date')).toHaveValue('2026-07-29');
  });

  it('updates the selected session in every dashboard after it is moved', async () => {
    const saved = { ...session, date: '2026-08-11' };
    vi.mocked(setSession).mockResolvedValue(saved);
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'calendar' }));
    renderPage();
    await screen.findByTestId('sessions-calendar');
    act(() => children.calendar!.selection.selectSession(session));

    await act(() => children.calendar!.actions.move(session, saved.date));

    expect(children.attendance?.session).toBe(saved);
    expect(children.notes?.session).toBe(saved);
  });

  it('clears the selected session from every dashboard after it is deleted', async () => {
    renderPage();
    await screen.findByTestId('sessions-table');
    act(() => children.table!.selection.selectSession(session));

    act(() => children.table!.actions.delete(session));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(children.attendance?.session).toBeNull());
    expect(children.notes?.session).toBeNull();
  });
});

/** Opens Sessions with real preferences and isolated queries.
 * @example renderPage()
 */
function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={['/programming/sessions']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Sessions />
    </MemoryRouter>,
  );
}

/** Returns the latest page preferences supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pagePreferences().search?.appliedValue // current domain search text
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}
