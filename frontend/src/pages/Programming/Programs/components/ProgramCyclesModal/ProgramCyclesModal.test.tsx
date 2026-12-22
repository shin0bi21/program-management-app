import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { getCycleReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import ProgramCyclesModal from './ProgramCyclesModal';

vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));

const program: Program = {
  id: 'program-1', title: 'Skills', enrollmentRequired: true, minAge: null, maxAge: null,
  defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null, description: null, categoryIds: ['session', 'planning_prep'], type: 'youth',
};

it('offers to retry a failed assignment load before displaying cycle choices', async () => {
  vi.mocked(getCycleReferences).mockResolvedValue([]);
  vi.mocked(getProgramCycleAssignments).mockRejectedValueOnce(new Error('Assignments unavailable')).mockResolvedValue([]);
  renderOpenModal(ProgramCyclesModal, { program, onSave: vi.fn() });

  expect(await screen.findByRole('alert')).toHaveTextContent('Assignments unavailable');
  expect(screen.queryByRole('group', { name: 'Assigned cycles' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry assignments' }));
  await waitFor(() => expect(getProgramCycleAssignments).toHaveBeenCalledTimes(2));
  expect(getProgramCycleAssignments).toHaveBeenLastCalledWith(undefined, { includeAllPrograms: true }, { signal: expect.any(AbortSignal) });
});
