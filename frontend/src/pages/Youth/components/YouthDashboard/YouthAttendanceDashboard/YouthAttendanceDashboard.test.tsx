import type { ComponentProps } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import { makeYouthProfile } from '../../../../../tests/factories/youth';
import type { AttendanceGroup } from '../../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import useYouthAttendanceData from './hooks/useYouthAttendanceData';
import YouthAttendanceDashboard from './YouthAttendanceDashboard';

vi.mock('./hooks/useYouthAttendanceData', () => ({ default: vi.fn() }));
vi.mock('../../../../../common/features/Attendance/ViewAttendanceModal', () => ({
  default: ({ data }: ComponentProps<typeof import('../../../../../common/features/Attendance/ViewAttendanceModal').default>) => <div role="dialog" aria-label="Attendance report">{data.programCycle.program} · {data.programCycle.cycle}</div>,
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
const loaded = { attendance: { groups: [attendance] }, loading: false, error: null, retry: vi.fn() };

const baseProps = { queryKey: ['youth'], youth: makeYouthProfile(), canManageAttendance: false, canManageSessionNotes: false, canViewReport: false, onSave: vi.fn() };

describe('YouthAttendanceDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useYouthAttendanceData).mockReturnValue({ ...loaded, attendance: null });
  });

  it('shows an empty state when there is no participation', () => {
    render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" />);
    expect(screen.getByText('No attendance available.')).toBeInTheDocument();
  });

  it('opens the selected program/cycle group and clears its interaction when youth changes', () => {
    const otherGroup = { ...attendance, programCycle: { ...attendance.programCycle, programId: 'program-2', program: 'Art' } };
    vi.mocked(useYouthAttendanceData).mockReturnValue({ ...loaded, attendance: { groups: [attendance, otherGroup] } });
    const view = render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canManageAttendance canViewReport />);

    expect(screen.getAllByText(/Present 1.*Late 0.*Absent 0/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance for Soft Skills · Summer 2026' }));
    expect(screen.getByRole('dialog', { name: 'Manage Attendance' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'View attendance report for Art · Summer 2026' }));
    expect(screen.getByRole('dialog', { name: 'Attendance report' })).toHaveTextContent('Art · Summer 2026');
    vi.mocked(useYouthAttendanceData).mockReturnValue({ ...loaded, attendance: { groups: [] } });
    view.rerender(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canViewReport />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    vi.mocked(useYouthAttendanceData).mockReturnValue(loaded);
    view.rerender(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canViewReport />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View attendance report for Soft Skills · Summer 2026' }));
    view.rerender(<YouthAttendanceDashboard {...baseProps} youthId="youth-2" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    [true, 'shows'],
    [false, 'hides'],
  ])('passes session-note write access to the attendance editor (%s %s Add Note)', (canManageSessionNotes) => {
    vi.mocked(useYouthAttendanceData).mockReturnValue(loaded);
    render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" canManageAttendance canManageSessionNotes={canManageSessionNotes} />);

    fireEvent.click(screen.getByRole('button', { name: 'Manage attendance for Soft Skills · Summer 2026' }));

    expect(screen.queryAllByRole('button', { name: '+ Add Note' })).toHaveLength(canManageSessionNotes ? 1 : 0);
  });

  it('shows loading and provides retry for a failed attendance request', () => {
    vi.mocked(useYouthAttendanceData).mockReturnValue({ ...loaded, attendance: null, loading: true });
    const view = render(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" />);
    expect(screen.getByRole('status', { name: 'Loading attendance…' })).toBeInTheDocument();

    vi.mocked(useYouthAttendanceData).mockReturnValue({ ...loaded, error: 'Could not load attendance.' });
    view.rerender(<YouthAttendanceDashboard {...baseProps} youthId="youth-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(loaded.retry).toHaveBeenCalledOnce();
  });
});
