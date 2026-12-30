import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { getAttendance } from '../../../../../common/features/Attendance/api/attendance.api';
import ViewAttendanceModal from '../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal';
import ProgramOverviewDashboard from './ProgramOverviewDashboard';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';

vi.mock('../../../../../common/features/Attendance/api/attendance.api', () => ({ getAttendance: vi.fn() }));
vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));
vi.mock('../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal', () => ({
  default: vi.fn(() => null),
}));

const program: Program = {
  id: 'program-1', title: 'Art', description: 'Make art together.',
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', categoryIds: ['session', 'planning_prep'], type: 'youth',
  enrollmentRequired: true, minAge: null, maxAge: null,
};
const programCycle: ProgramCycleAssignment = {
  programId: program.id, program: program.title,
  enrollmentRequired: true, minAge: null, maxAge: null,
  cycleId: 'cycle-1', cycle: 'Fall', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'active',
  enrolledCount: 12,
  uniqueAttendeeCount: 10,
};
const openProgramCycle: ProgramCycleAssignment = {
  ...programCycle, cycleId: 'cycle-2', cycle: 'Winter',
  enrollmentRequired: false, startsOn: '2027-01-01', endsOn: '2027-04-01', status: 'upcoming',
};
describe('ProgramOverviewDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([programCycle, openProgramCycle]);
    vi.mocked(getAttendance).mockResolvedValue({ groups: [{ programCycle, youth: [], averageAttendance: 75 }] });
  });

  it('shows selection, loading, and filtered empty states without current-cycle actions', async () => {
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([]);
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} program={null} />);

    expect(screen.getByRole('heading', { name: 'Program Overview' })).toBeInTheDocument();
    const metrics = within(screen.getByRole('region', { name: 'Program metrics' }));
    expect(metrics.getAllByText('—')).toHaveLength(2);
    expect(metrics.queryByText('Select a program to view its current cycle.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(getProgramCycleAssignments).not.toHaveBeenCalled();

    rerender(<ProgramOverviewDashboard {...props} />);
    expect(screen.getByRole('status', { name: 'Loading program enrollments…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();

    expect(await screen.findByText('No current cycle for this program.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `${program.title} Overview` })).toBeInTheDocument();
    expect(getAttendance).not.toHaveBeenCalled();
  });

  it('shows only the current cycle and delegates its actions', async () => {
    const props = makeProps();
    render(<ProgramOverviewDashboard {...props} />);

    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(getProgramCycleAssignments).toHaveBeenCalledWith(program.id, { signal: expect.any(AbortSignal) });
    expect(getAttendance).toHaveBeenCalledWith(programCycle, { signal: expect.any(AbortSignal) });
    expect(screen.getByRole('heading', { name: 'Art - Fall Overview' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Art - Winter Overview' })).not.toBeInTheDocument();

    const enrolled = within(screen.getByRole('region', { name: 'Fall' }));
    expect(enrolled.getByText('Enrollment').nextElementSibling).toHaveTextContent('12');
    expect(enrolled.getByText('Average attendance').nextElementSibling).toHaveTextContent('75%');

    const header = screen.getByRole('heading', { name: 'Art - Fall Overview' }).parentElement!;
    fireEvent.click(within(header).getByRole('button', { name: 'Manage Enrollments' }));
    fireEvent.click(within(header).getByRole('button', { name: 'Attendance Report' }));
    expect(props.onManageEnrollments).toHaveBeenCalledWith(programCycle);
    expect(vi.mocked(ViewAttendanceModal).mock.lastCall?.[0]).toEqual({ attendance: { programCycle, youth: [], averageAttendance: 75 } });
  });

  it('shows the internal program overview without requesting youth cycle assignments', () => {
    render(<ProgramOverviewDashboard
      {...makeProps()}
      program={{
        id: 'operations', title: 'Operations', description: null, type: 'internal', enrollmentRequired: null,
        minAge: null, maxAge: null, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
      }}
    />);

    expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attendance Report' })).not.toBeInTheDocument();
    expect(getProgramCycleAssignments).not.toHaveBeenCalled();
  });

  it('shows an empty state when only past and upcoming programCycles exist', async () => {
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      { ...programCycle, startsOn: '2026-01-01', endsOn: '2026-06-30', status: 'completed' }, openProgramCycle,
    ]);
    render(<ProgramOverviewDashboard {...makeProps()} />);
    expect(await screen.findByText('No current cycle for this program.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
  });

  it('applies report and write permissions independently', async () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} canViewYouthReport={false} />);

    await screen.findByRole('heading', { name: 'Art - Fall Overview' });
    expect(screen.queryByRole('button', { name: 'Attendance Report' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeInTheDocument();
    expect(getAttendance).not.toHaveBeenCalled();

    rerender(<ProgramOverviewDashboard {...props} canManageEnrollments={false} />);
    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeInTheDocument();
  });

  it('keeps the current drop-in report disabled', async () => {
    const dropInCycle: ProgramCycleAssignment = {
      ...openProgramCycle, startsOn: programCycle.startsOn, endsOn: programCycle.endsOn, status: 'active',
    };
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([dropInCycle]);
    vi.mocked(getAttendance).mockResolvedValue({ groups: [{ programCycle: dropInCycle, youth: [], averageAttendance: 75 }] });
    render(<ProgramOverviewDashboard {...makeProps()} />);

    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
  });

  it('preserves the shell and metric labels while loading a different program', async () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} />);
    await screen.findByText('75%');

    vi.mocked(getProgramCycleAssignments).mockReturnValue(new Promise(() => {}));
    rerender(<ProgramOverviewDashboard {...props} program={{ ...program, id: 'program-2', title: 'Music' }} />);

    expect(screen.getByText('Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Average attendance')).toBeInTheDocument();
    expect(screen.queryByText('75%')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(getProgramCycleAssignments).toHaveBeenLastCalledWith('program-2', { signal: expect.any(AbortSignal) });
  });

  it('preserves a failed program-cycle load as unavailable and recovers on retry', async () => {
    vi.mocked(getProgramCycleAssignments).mockRejectedValueOnce(new Error('Request failed'));
    render(<ProgramOverviewDashboard {...makeProps()} />);

    expect(await screen.findByText('Program enrollments unavailable')).toBeInTheDocument();
    expect(screen.getByText('Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Average attendance')).toBeInTheDocument();
    expect(screen.queryByText('No current cycle for this program.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Art - Fall Overview' })).toBeInTheDocument();
    expect(screen.queryByText('Program enrollments unavailable')).not.toBeInTheDocument();
  });
});

/** Supplies the selected program context and permissions. @example makeProps().program.title // Art */
function makeProps() {
  return {
    program, canManageEnrollments: true, canViewYouthReport: true, onManageEnrollments: vi.fn(),
  };
}
