import type { ComponentProps } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import type { PreferenceValue } from '../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import Sessions from './Sessions';
import { getCycleReferences } from '../../../common/features/referenceData/api/referenceData.api';
import { referenceDataKeys } from '../../../common/features/referenceData/hooks/useReferenceData';
import { makeCycle } from '../../../tests/factories/cycle';
import { makeProgram } from '../../../tests/factories/program';
import { makeProgramSession } from '../../../tests/factories/session';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { getSessionReferenceData } from './api/sessions.api';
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
vi.mock('./api/sessions.api', () => ({ getSessionReferenceData: vi.fn() }));
const auth = vi.hoisted(() => ({ user: { id: 'user-1' }, permissions: [] as string[] }));
vi.mock('../../../auth/session', () => ({ useAuth: () => auth }));
const preferences = vi.hoisted(() => ({
  value: null as PreferenceValue | null, getPreference: vi.fn(), setPreference: vi.fn(),
}));
vi.mock('../../../common/features/Preferences/account/api/preferences.api', () => ({
  getPreference: preferences.getPreference, setPreference: preferences.setPreference,
}));

const program = { ...makeProgram(), nextSessionDate: '2026-07-28' };
const session = makeProgramSession({ programId: program.id, program: program.title });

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
    preferences.setPreference.mockImplementation(async (_key: string, value: PreferenceValue) => {
      preferences.value = value;
      return value;
    });
    vi.mocked(getSessionReferenceData).mockResolvedValue({
      programs: [program], sessionTypes: [{ id: 'Regular', name: 'Regular' }, { id: 'Field Trip', name: 'Field Trip' }],
      statuses: [{ id: 'upcoming', name: 'Upcoming' }, { id: 'completed', name: 'Completed' }, { id: 'cancelled', name: 'Cancelled' }],
    });
    vi.mocked(getCycleReferences).mockResolvedValue([
      makeCycle(),
      makeCycle({ id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'upcoming' }),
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

  it('updates the selected session in every dashboard after it is saved, then clears it once deleted', async () => {
    const saved = { ...session, date: '2026-08-11' };
    renderPage();
    await screen.findByTestId('sessions-table');
    act(() => children.table!.selection.selectSession(session));
    expect(children.table?.selection.selectedSessionId).toBe(session.id);

    act(() => children.table!.selection.syncSelectedSession(saved));
    expect(children.attendance?.session).toBe(saved);
    expect(children.notes?.session).toBe(saved);

    act(() => children.table!.selection.removeSelectedSession(session.id));
    expect(children.attendance?.session).toBeNull();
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
