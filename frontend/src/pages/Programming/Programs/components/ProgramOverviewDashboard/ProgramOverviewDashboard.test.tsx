import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import ViewAttendanceModal from '../../../../../common/features/Attendance/components/ViewAttendanceModal/ViewAttendanceModal';
import ProgramOverviewDashboard from './ProgramOverviewDashboard';
import { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';

vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useQuery: () => ({ data: { groups: [{ programCycle, youth: [], averageAttendance: 75 }] }, error: null, refetch: vi.fn() }),
}));
vi.mock('../../hooks/data/useProgramCycleAssignments', () => ({ useProgramCycleAssignments: vi.fn() }));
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
/** Supplies the selected program context and permissions. @example makeProps().program.title // Art */
const makeProps = () => ({
  program, canManageEnrollments: true, canViewYouthReport: true, onManageEnrollments: vi.fn(),
});

describe('ProgramOverviewDashboard', () => {
  beforeEach(() => {
    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [programCycle, openProgramCycle], loading: false, ready: true, error: '', refresh: vi.fn() });
  });

  it('shows selection, loading, and filtered empty states without current-cycle actions', () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} program={null} />);

    expect(screen.getByRole('heading', { name: 'Program Overview' })).toBeInTheDocument();
    const metrics = within(screen.getByRole('region', { name: 'Program metrics' }));
    expect(metrics.getAllByText('—')).toHaveLength(2);
    expect(metrics.queryByText('Select a program to view its current cycle.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();

    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: true, ready: false, error: '', refresh: vi.fn() });
    rerender(<ProgramOverviewDashboard {...props} />);
    expect(screen.getByRole('status', { name: 'Loading program enrollments…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();

    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: false, ready: true, error: '', refresh: vi.fn() });
    rerender(<ProgramOverviewDashboard {...props} />);
    expect(screen.getByRole('heading', { name: `${program.title} Overview` })).toBeInTheDocument();
    expect(screen.getByText('No current cycle for this program.')).toBeInTheDocument();
  });

  it('preserves a failed program-cycle load as unavailable and offers recovery', () => {
    const props = makeProps();
    const onRetry = vi.fn<ReturnType<typeof useProgramCycleAssignments>['refresh']>();
    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: false, ready: true, error: 'Request failed', refresh: onRetry });
    render(<ProgramOverviewDashboard {...props} />);

    expect(screen.getByText('Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Average attendance')).toBeInTheDocument();
    expect(screen.getByText('Program enrollments unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No current cycle for this program.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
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
    expect(useProgramCycleAssignments).toHaveBeenLastCalledWith(undefined, false);
  });

  it('shows only the current cycle and delegates its actions', () => {
    const props = makeProps();
    render(<ProgramOverviewDashboard {...props} />);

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

  it('shows an empty state when only past and upcoming programCycles exist', () => {
    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [
      { ...programCycle, startsOn: '2026-01-01', endsOn: '2026-06-30', status: 'completed' }, openProgramCycle,
    ], loading: false, ready: true, error: '', refresh: vi.fn() });
    render(<ProgramOverviewDashboard {...makeProps()} />);
    expect(screen.getByText('No current cycle for this program.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
  });

  it('keeps the current drop-in report disabled', () => {
    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [
      { ...openProgramCycle, startsOn: programCycle.startsOn, endsOn: programCycle.endsOn, status: 'active' },
    ], loading: false, ready: true, error: '', refresh: vi.fn() });
    render(<ProgramOverviewDashboard {...makeProps()} />);
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
  });

  it('applies report and write permissions independently', () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} canManageEnrollments={false} />);

    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeInTheDocument();

    rerender(<ProgramOverviewDashboard {...props} canViewYouthReport={false} />);
    expect(screen.queryByRole('button', { name: 'Attendance Report' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeInTheDocument();
  });

  it('preserves the shell and metric labels while loading a different program', () => {
    const props = makeProps();
    const view = render(<ProgramOverviewDashboard {...props} />);

    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: true, ready: false, error: '', refresh: vi.fn() });
    view.rerender(<ProgramOverviewDashboard {...props} program={{ ...program, id: 'program-2', title: 'Music' }} />);

    expect(screen.getByText('Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Average attendance')).toBeInTheDocument();
    expect(screen.queryByText('75%')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
  });
});
