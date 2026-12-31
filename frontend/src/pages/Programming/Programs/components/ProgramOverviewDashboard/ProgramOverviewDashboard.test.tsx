import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProgram } from '../../../../../tests/factories/program';
import { makeProgramCycle } from '../../../../../tests/factories/programCycle';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import type { ProgramOverview } from '../../../../../../../backend/src/features/programming/programs/dashboard/contracts/programDashboard.schemas';
import ManageEnrollmentsModal from '../ManageEnrollmentsModal/ManageEnrollmentsModal';
import ProgramAttendanceModal from '../ProgramAttendanceModal/ProgramAttendanceModal';
import ProgramOverviewDashboard from './ProgramOverviewDashboard';
import { getProgramOverview } from './api/programOverview.api';

vi.mock('./api/programOverview.api', () => ({ getProgramOverview: vi.fn() }));
// Each form and its save belong to that modal's own tests.
vi.mock('../ManageEnrollmentsModal/ManageEnrollmentsModal', () => ({ default: vi.fn(() => null) }));
vi.mock('../ProgramAttendanceModal/ProgramAttendanceModal', () => ({ default: vi.fn(() => null) }));

const program = makeProgram({ title: 'Art' });
const currentCycle: NonNullable<ProgramOverview['currentCycle']> = {
  ...makeProgramCycle({ program: program.title, cycle: 'Fall', enrolledCount: 12, uniqueAttendeeCount: 10 }),
  averageAttendance: 75,
};

describe('ProgramOverviewDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramOverview).mockResolvedValue({ currentCycle });
  });

  it('asks for a program before loading its overview', () => {
    render(<ProgramOverviewDashboard {...makeProps()} program={null} />);

    expect(screen.getByRole('heading', { name: 'Program Overview' })).toBeInTheDocument();
    expect(screen.getByText('Select a program to view its overview.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    expect(getProgramOverview).not.toHaveBeenCalled();
  });

  it('replaces the previous program while another loads', async () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} />);
    await screen.findByText('75%');

    vi.mocked(getProgramOverview).mockReturnValue(new Promise(() => {}));
    rerender(<ProgramOverviewDashboard {...props} program={{ ...program, id: 'program-2', title: 'Music' }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading program overview…');
    expect(screen.queryByText('75%')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(getProgramOverview).toHaveBeenLastCalledWith('program-2', { signal: expect.any(AbortSignal) });
  });

  it('recovers when the overview fails to load', async () => {
    vi.mocked(getProgramOverview).mockRejectedValueOnce(new Error('Offline'));
    render(<ProgramOverviewDashboard {...makeProps()} />);

    expect(await screen.findByText('Program overview unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Art - Fall Overview' })).toBeInTheDocument();
  });

  it('shows the empty message without a current cycle', async () => {
    vi.mocked(getProgramOverview).mockResolvedValue({ currentCycle: null });
    render(<ProgramOverviewDashboard {...makeProps()} />);

    expect(await screen.findByText('No current cycle for this program.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
  });

  it('shows the internal program overview without requesting an overview', () => {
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
    expect(getProgramOverview).not.toHaveBeenCalled();
  });

  it('shows enrollment and average attendance for the current cycle', async () => {
    render(<ProgramOverviewDashboard {...makeProps()} />);

    const cycle = within(await screen.findByRole('region', { name: 'Fall' }));
    expect(screen.getByRole('heading', { name: 'Art - Fall Overview' })).toBeInTheDocument();
    expect(cycle.getByText('Enrollment').nextElementSibling).toHaveTextContent('12');
    expect(cycle.getByText('Average attendance').nextElementSibling).toHaveTextContent('75%');
    expect(getProgramOverview).toHaveBeenCalledExactlyOnceWith(program.id, { signal: expect.any(AbortSignal) });
  });

  it('counts attendees and keeps the report disabled for a drop-in program', async () => {
    vi.mocked(getProgramOverview).mockResolvedValue({ currentCycle: { ...currentCycle, enrollmentRequired: false } });
    render(<ProgramOverviewDashboard {...makeProps()} />);

    expect((await screen.findByText('Youth attended')).nextElementSibling).toHaveTextContent('10');
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
  });

  it('shows each action only with its own permission', async () => {
    const props = makeProps();
    const { rerender } = render(<ProgramOverviewDashboard {...props} canViewYouthReport={false} />);

    await screen.findByRole('heading', { name: 'Art - Fall Overview' });
    expect(screen.queryByRole('button', { name: 'Attendance Report' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Enrollments' })).toBeInTheDocument();

    rerender(<ProgramOverviewDashboard {...props} canManageEnrollments={false} />);
    expect(screen.queryByRole('button', { name: 'Manage Enrollments' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attendance Report' })).toBeInTheDocument();
  });

  it('reloads the overview after enrollments are saved', async () => {
    render(<ProgramOverviewDashboard {...makeProps()} />);
    await screen.findByText('75%');

    fireEvent.click(screen.getByRole('button', { name: 'Manage Enrollments' }));
    const modal = vi.mocked(ManageEnrollmentsModal).mock.lastCall![0];
    expect(modal.assignment).toEqual(currentCycle);
    vi.mocked(getProgramOverview).mockResolvedValue({ currentCycle: { ...currentCycle, enrolledCount: 13 } });
    await act(() => modal.onSaved());

    expect(await screen.findByText('13')).toBeInTheDocument();
  });

  it('opens the attendance report for the current cycle', async () => {
    render(<ProgramOverviewDashboard {...makeProps()} />);
    await screen.findByText('75%');

    fireEvent.click(screen.getByRole('button', { name: 'Attendance Report' }));

    await waitFor(() => expect(vi.mocked(ProgramAttendanceModal).mock.lastCall?.[0]).toEqual({ programCycle: currentCycle }));
  });
});

/** Supplies the selected program context and permissions. @example makeProps().program.title // Art */
function makeProps() {
  return { program, canManageEnrollments: true, canViewYouthReport: true };
}
