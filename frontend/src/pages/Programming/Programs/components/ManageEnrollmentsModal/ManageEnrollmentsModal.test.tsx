import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramEnrollmentYouth } from '../../../../../tests/factories/programEnrollments';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import ManageEnrollmentsModal, { type ManageEnrollmentsModalProps } from './ManageEnrollmentsModal';

const api = vi.hoisted(() => ({ getProgramEnrollmentYouth: vi.fn() }));
vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramEnrollmentYouth: api.getProgramEnrollmentYouth }));

const assignment = {
  programId: 'program-1', program: 'Soft Skills', enrollmentRequired: true,
  minAge: 12, maxAge: 15, cycleId: 'cycle-summer-2026', cycle: 'Summer 2026',
  startsOn: '2026-06-30', endsOn: '2026-08-31', status: 'active' as const,
  enrolledCount: 1,
  uniqueAttendeeCount: 0,
};

describe('ManageEnrollmentsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getProgramEnrollmentYouth.mockResolvedValue([
      makeProgramEnrollmentYouth({
        id: 'youth-1', firstName: 'Already', lastName: 'Enrolled', dateOfBirth: '2012-01-01', age: 14,
        schoolName: null, programCycles: [{ programId: assignment.programId, cycleId: assignment.cycleId, withdrawnOn: null }],
      }),
      makeProgramEnrollmentYouth({ id: 'youth-2', firstName: 'Not', lastName: 'Enrolled', dateOfBirth: '2010-01-01', age: 15, schoolName: 'Central School' }),
    ]);
  });

  it('edits checkbox payloads locally and saves the complete selection', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ManageEnrollmentsModalProps['onSave']>().mockResolvedValue(undefined);
    renderEnrollments(onSave);

    expect(screen.getByRole('heading', { name: 'Soft Skills - Summer 2026 Enrollments' })).toBeInTheDocument();
    const enrolled = await screen.findByRole('checkbox', { name: /Already Enrolled/ });
    const available = screen.getByRole('checkbox', { name: /Not Enrolled/ });
    expect(enrolled).toBeChecked();
    expect(available).not.toBeChecked();
    expect(screen.getByText(/Central School/)).toBeInTheDocument();

    await user.click(available);

    expect(available).toBeChecked();
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(assignment, ['youth-1', 'youth-2']));
  });

  it('filters eligible youth live while preserving already selected membership', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ManageEnrollmentsModalProps['onSave']>().mockResolvedValue(undefined);
    renderEnrollments(onSave);

    await screen.findByRole('checkbox', { name: /Already Enrolled/ });

    await user.type(screen.getByRole('textbox', { name: 'Search Program cycle enrollments' }), 'central');
    expect(screen.queryByRole('checkbox', { name: /Already Enrolled/ })).not.toBeInTheDocument();
    const match = screen.getByRole('checkbox', { name: /Not Enrolled/ });
    await user.click(match);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(assignment, ['youth-1', 'youth-2']));
  });

  it('shows enrollment loading failures as accessible errors', async () => {
    api.getProgramEnrollmentYouth.mockRejectedValue(new Error('enrollments unavailable'));

    renderEnrollments();

    expect(await screen.findByRole('alert')).toHaveTextContent('enrollments unavailable');
    expect(screen.queryByText('No eligible youth found.')).not.toBeInTheDocument();
  });
});

function renderEnrollments(onSave: ManageEnrollmentsModalProps['onSave'] = vi.fn()) {
  renderOpenModal(ManageEnrollmentsModal, { assignment, onSave });
}
