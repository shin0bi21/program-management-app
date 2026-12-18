import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import ProgramOverviewDashboard from './ProgramOverviewDashboard';
import { useProgramCycleAssignments } from '../../hooks/data/useProgramCycleAssignments';
import { setProgramRoster } from '../../api/programCycleAssignments.api';
import { syncProgramCycleAssignmentChanges } from '../../hooks/actions/programCycleAssignmentCache';

vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useQuery: () => ({ data: { groups: [{ programCycle, youth: [], averageAttendance: 75 }] }, error: null, refetch: vi.fn() }),
}));
vi.mock('../../hooks/data/useProgramCycleAssignments', () => ({ useProgramCycleAssignments: vi.fn() }));
vi.mock('../../api/programCycleAssignments.api', () => ({ setProgramRoster: vi.fn() }));
vi.mock('../../hooks/actions/programCycleAssignmentCache', () => ({ syncProgramCycleAssignmentChanges: vi.fn() }));
vi.mock('../ManageRosterModal/ManageRosterModal', () => ({
  default: ({ assignment, onSave }: ComponentProps<typeof import('../ManageRosterModal/ManageRosterModal').default>) => (
    <div role="dialog" aria-label={`Roster for ${assignment.cycle}`}>
      <button type="button" onClick={() => void onSave(['youth-2'])}>Save roster</button>
    </div>
  ),
}));
vi.mock('../../../../../common/features/Attendance/ViewAttendanceModal', () => ({
  default: ({ data }: ComponentProps<typeof import('../../../../../common/features/Attendance/ViewAttendanceModal').default>) => <div role="dialog" aria-label={`Report for ${data.programCycle.cycle}`} />,
}));

const program: Program = {
  id: 'program-1', title: 'Art', description: 'Make art together.',
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', type: 'youth',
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
  program, canManageRoster: true, canViewYouthReport: true,
});

describe('ProgramOverviewDashboard', () => {
  beforeEach(() => {
    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [programCycle, openProgramCycle], loading: false, ready: true, error: '', refresh: vi.fn() });
  });

  it('shows selection, loading, and filtered empty states without current-cycle actions', () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} program={null} />);

    expect(screen.getByRole('heading', { name: 'Program Overview' })).toBeInTheDocument();
    expect(screen.getByText('Select a program to view its current cycle.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Roster' })).toBeDisabled();

    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: true, ready: false, error: '', refresh: vi.fn() });
    rerender(<ProgramOverviewDashboard {...props} />);
    expect(screen.getByRole('status', { name: 'Loading program rosters…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Roster' })).toBeDisabled();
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
    expect(screen.getByText('Program rosters unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No current cycle for this program.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Roster' })).toBeDisabled();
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
    expect(screen.queryByRole('button', { name: 'Manage Roster' })).not.toBeInTheDocument();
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
    fireEvent.click(within(header).getByRole('button', { name: 'Manage Roster' }));
    fireEvent.click(within(header).getByRole('button', { name: 'Attendance Report' }));
    expect(screen.getByRole('dialog', { name: 'Roster for Fall' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Report for Fall' })).toBeInTheDocument();
  });

  it('saves the current cycle roster and reconciles the saved enrollments', async () => {
    const saved = { programCycle: { ...programCycle, enrolledCount: 13 }, updatedYouth: [] };
    vi.mocked(setProgramRoster).mockResolvedValue(saved);
    render(<ProgramOverviewDashboard {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Roster' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save roster' }));

    expect(setProgramRoster).toHaveBeenCalledExactlyOnceWith(programCycle, { youthIds: ['youth-2'] });
    await waitFor(() => expect(syncProgramCycleAssignmentChanges).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      updatedProgramCycles: [saved.programCycle],
      updatedYouth: [],
      removedProgramCycles: [],
    }));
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
    expect(screen.queryByRole('button', { name: 'Manage Roster' })).not.toBeInTheDocument();
  });

  it('applies report and write permissions independently', () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} canManageRoster={false} />);

    expect(screen.queryByRole('button', { name: 'Manage Roster' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeInTheDocument();

    rerender(<ProgramOverviewDashboard {...props} canViewYouthReport={false} />);
    expect(screen.queryByRole('button', { name: 'Attendance Report' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Roster' })).toBeInTheDocument();
  });

  it('preserves the shell and metric labels while loading a different program', () => {
    const props = makeProps();
    const view = render(<ProgramOverviewDashboard {...props} />);

    vi.mocked(useProgramCycleAssignments).mockReturnValue({ assignments: [], loading: true, ready: false, error: '', refresh: vi.fn() });
    view.rerender(<ProgramOverviewDashboard {...props} program={{ ...program, id: 'program-2', title: 'Music' }} />);

    expect(screen.getByText('Enrollment')).toBeInTheDocument();
    expect(screen.getByText('Average attendance')).toBeInTheDocument();
    expect(screen.queryByText('75%')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Roster' })).toBeDisabled();
  });
});
