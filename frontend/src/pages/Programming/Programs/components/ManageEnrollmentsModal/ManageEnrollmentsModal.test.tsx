import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramCycle } from '../../../../../tests/factories/programCycle';
import { makeProgramEnrollmentYouth } from '../../../../../tests/factories/programEnrollments';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import ManageEnrollmentsModal, { type ManageEnrollmentsModalProps } from './ManageEnrollmentsModal';

const api = vi.hoisted(() => ({ getProgramEnrollmentYouth: vi.fn(), setProgramEnrollments: vi.fn() }));
vi.mock('../../api/programCycleAssignments.api', () => api);

const assignment = makeProgramCycle();

describe('ManageEnrollmentsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.setProgramEnrollments.mockResolvedValue(undefined);
    api.getProgramEnrollmentYouth.mockResolvedValue([
      makeProgramEnrollmentYouth({
        id: 'youth-1', firstName: 'Already', lastName: 'Enrolled', dateOfBirth: '2012-01-01', age: 14,
        schoolName: null, programCycles: [{ programId: assignment.programId, cycleId: assignment.cycleId, withdrawnOn: null }],
      }),
      makeProgramEnrollmentYouth({ id: 'youth-2', firstName: 'Not', lastName: 'Enrolled', dateOfBirth: '2010-01-01', age: 15, schoolName: 'Central School' }),
    ]);
  });

  it('filters eligible youth live and saves them with the already selected membership', async () => {
    const user = userEvent.setup();
    const onSaved = openEnrollments();

    await screen.findByRole('checkbox', { name: /Already Enrolled/ });

    await user.type(screen.getByRole('textbox', { name: 'Search Program cycle enrollments' }), 'central');
    expect(screen.queryByRole('checkbox', { name: /Already Enrolled/ })).not.toBeInTheDocument();
    const match = screen.getByRole('checkbox', { name: /Not Enrolled/ });
    await user.click(match);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(api.setProgramEnrollments).toHaveBeenCalledExactlyOnceWith(assignment, { youthIds: ['youth-1', 'youth-2'] });
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    api.setProgramEnrollments.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    const onSaved = openEnrollments();

    await screen.findByRole('checkbox', { name: /Already Enrolled/ });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows enrollment loading failures as accessible errors', async () => {
    api.getProgramEnrollmentYouth.mockRejectedValue(new Error('enrollments unavailable'));

    openEnrollments();

    expect(await screen.findByRole('alert')).toHaveTextContent('enrollments unavailable');
    expect(screen.queryByText('No eligible youth found.')).not.toBeInTheDocument();
  });
});

/** Opens the enrollments editor for the assignment, and returns its saved callback. */
function openEnrollments() {
  const onSaved = vi.fn<ManageEnrollmentsModalProps['onSaved']>().mockResolvedValue(undefined);
  renderOpenModal(ManageEnrollmentsModal, { assignment, onSaved });
  return onSaved;
}
