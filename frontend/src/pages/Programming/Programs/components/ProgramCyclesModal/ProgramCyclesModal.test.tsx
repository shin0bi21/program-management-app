import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { getCycleReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeProgram } from '../../../../../tests/factories/program';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import ProgramCyclesModal from './ProgramCyclesModal';

vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));

const program = makeProgram();

it('offers to retry a failed assignment load before displaying cycle choices', async () => {
  vi.mocked(getCycleReferences).mockResolvedValue([]);
  vi.mocked(getProgramCycleAssignments).mockRejectedValueOnce(new Error('Assignments unavailable')).mockResolvedValue([]);
  renderOpenModal(ProgramCyclesModal, { program, onSave: vi.fn() });

  expect(await screen.findByRole('alert')).toHaveTextContent('Assignments unavailable');
  expect(screen.queryByRole('group', { name: 'Assigned cycles' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry assignments' }));
  await waitFor(() => expect(getProgramCycleAssignments).toHaveBeenCalledTimes(2));
  expect(getProgramCycleAssignments).toHaveBeenLastCalledWith({ signal: expect.any(AbortSignal) });
});
