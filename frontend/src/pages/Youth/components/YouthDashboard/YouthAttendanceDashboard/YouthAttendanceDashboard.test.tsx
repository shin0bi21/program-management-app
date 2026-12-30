import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import { makeYouthProfile } from '../../../../../tests/factories/youth';
import type { AttendanceGroup } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import { getAttendance } from '../../../../../common/features/Attendance/api/attendance.api';
import ViewAttendanceModal from '../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal';
import YouthAttendanceDashboard from './YouthAttendanceDashboard';

vi.mock('../../../../../common/features/Attendance/api/attendance.api', () => ({ getAttendance: vi.fn() }));
vi.mock('../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal', () => ({
  default: vi.fn(() => null),
}));

const attendance: AttendanceGroup = {
  averageAttendance: 100,
  programCycle: { cycleId: 'cycle-1', cycle: 'Summer 2026', programId: 'program-1', program: 'Soft Skills', enrollmentRequired: true },
  youth: [{ id: 'youth-1', firstName: 'Jamie', lastName: 'Test', presentCount: 1, lateCount: 0, absentCount: 0, sessions: [{
    id: 'session-1', sessionType: 'Regular', title: 'Teamwork',
    date: '2026-07-21', startTime: '17:00', completed: true,
    cancelledAt: null, status: 'present', notes: null, sessionNotes: [],
  }] }],
};

const baseProps = { queryKey: ['youth'], youth: makeYouthProfile(), canManageAttendance: false, canManageSessionNotes: false, onSave: vi.fn() };

describe('YouthAttendanceDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAttendance).mockResolvedValue({ groups: [attendance] });
  });

  it('requests the selected youth and shows an empty state when there is no participation', async () => {
    vi.mocked(getAttendance).mockResolvedValue({ groups: [] });
    const { rerender } = render(<YouthAttendanceDashboard {...baseProps} youthId={null} />);
    expect(screen.getByText('Select a row to view attendance.')).toBeInTheDocument();
    expect(getAttendance).not.toHaveBeenCalled();

    rerender(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" />);

    expect(await screen.findByText('No attendance available.')).toBeInTheDocument();
    expect(getAttendance).toHaveBeenCalledWith({ youthIds: ['youth-1'] }, { signal: expect.any(AbortSignal) });
  });

  it('opens the selected program and cycle for management or reporting', async () => {
    const otherGroup = { ...attendance, programCycle: { ...attendance.programCycle, programId: 'program-2', program: 'Art' } };
    vi.mocked(getAttendance).mockResolvedValue({ groups: [attendance, otherGroup] });
    render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canManageAttendance />);

    expect(await screen.findAllByText(/Present 1.*Late 0.*Absent 0/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance for Soft Skills · Summer 2026' }));
    expect(screen.getByRole('dialog', { name: 'Manage Attendance' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'View attendance report for Art · Summer 2026' }));
    expect(vi.mocked(ViewAttendanceModal).mock.lastCall?.[0]).toEqual({ attendance: otherGroup });
  });

  it.each([
    [true, 'shows'],
    [false, 'hides'],
  ])('passes session-note write access to the attendance editor (%s %s Add Note)', async (canManageSessionNotes) => {
    render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canManageAttendance canManageSessionNotes={canManageSessionNotes} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Manage attendance for Soft Skills · Summer 2026' }));

    expect(screen.queryAllByRole('button', { name: '+ Add Note' })).toHaveLength(canManageSessionNotes ? 1 : 0);
  });

  it('shows loading and recovers from a failed attendance request', async () => {
    vi.mocked(getAttendance).mockRejectedValueOnce(new Error('Offline'));
    render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" />);
    expect(screen.getByRole('status', { name: 'Loading attendance…' })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance unavailable');

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText(/Present 1/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
