import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import { getSessionRoster, setSessionAttendance } from '../../../api/sessions.api';
import type { SessionRosterMember } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import SessionAttendanceDashboard from './SessionAttendanceDashboard';

vi.mock('../../../api/sessions.api', () => ({ getSessionRoster: vi.fn(), setSessionAttendance: vi.fn() }));

const session = makeProgramSession();
const roster: SessionRosterMember[] = (['present', 'present', 'present', 'late', 'absent', null] as const).map((status, index) => ({
  youthId: `youth-${index}`, firstName: status ? 'Alex' : 'Sam', lastName: status ? 'Lee' : 'Unmarked',
  status, notes: null,
}));

describe('SessionAttendanceDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionRoster).mockResolvedValue(roster);
  });

  it('asks for a session before loading attendance', () => {
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={null} canWrite />);

    expect(screen.getByText('Select a session to view attendance.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage attendance' })).toBeDisabled();
    expect(getSessionRoster).not.toHaveBeenCalled();
  });

  it('keeps failures distinct from empty attendance and supports retry', async () => {
    vi.mocked(getSessionRoster).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce([]);
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />);

    expect(await screen.findByText('Session attendance unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No attendance.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No attendance.')).toBeInTheDocument();
  });

  it('counts the full roster when nobody has a recorded status', async () => {
    vi.mocked(getSessionRoster).mockResolvedValue(roster.map(member => ({ ...member, status: null })));
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />);

    expect(await screen.findByText('0/6')).toBeInTheDocument();
  });

  it('shows recorded attendance even when nobody attended', async () => {
    vi.mocked(getSessionRoster).mockResolvedValue(roster.slice(0, 5).map(member => ({ ...member, status: 'absent' })));
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />);

    expect(await screen.findByText('0/5')).toBeInTheDocument();
  });

  it('uses check-in language for open sessions', async () => {
    vi.mocked(getSessionRoster).mockResolvedValue(roster.slice(0, 5).map(member => ({ ...member, status: 'present' })));
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={{ ...session, enrollmentRequired: false }} canWrite />);

    expect(await screen.findByText('5 check-ins')).toBeInTheDocument();
  });

  it('hides Manage without write permission', async () => {
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite={false} />);

    expect(await screen.findByText('4/6')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage attendance' })).not.toBeInTheDocument();
  });

  it('saves marked attendance and reloads the total', async () => {
    vi.mocked(setSessionAttendance).mockResolvedValue(undefined);
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />);
    expect(await screen.findByText('4/6')).toBeInTheDocument();
    expect(getSessionRoster).toHaveBeenCalledWith(session.id, { signal: expect.any(AbortSignal) });
    vi.mocked(getSessionRoster).mockResolvedValue(roster.map(member => ({ ...member, status: member.status ?? 'present' })));

    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Attendance for Sam Unmarked' }));
    fireEvent.click(screen.getByRole('option', { name: 'Present' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('5/6')).toBeInTheDocument();
    expect(setSessionAttendance).toHaveBeenCalledExactlyOnceWith(session.id, expect.arrayContaining([
      { youthId: 'youth-5', status: 'present', notes: null },
    ]));
  });

  it('keeps the editor open when attendance fails to save', async () => {
    vi.mocked(setSessionAttendance).mockRejectedValue(new Error('offline'));
    render(<SessionAttendanceDashboard queryKey={['sessions']} session={session} canWrite />);
    await screen.findByText('4/6');

    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(getSessionRoster).toHaveBeenCalledOnce();
  });
});
    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance' }));
    expect(onManage).toHaveBeenCalledWith(session, roster);
  });
});
