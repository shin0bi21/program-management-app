import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCycleReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeCycle } from '../../../../../tests/factories/cycle';
import { makeProgram } from '../../../../../tests/factories/program';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import { setProgramCycles } from '../../api/programs.api';
import ProgramCyclesModal, { type ProgramCyclesModalProps } from './ProgramCyclesModal';

vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));
vi.mock('../../api/programs.api', () => ({ setProgramCycles: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));

const program = makeProgram();
const cycle = makeCycle();

describe('ProgramCyclesModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCycleReferences).mockResolvedValue([cycle]);
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([]);
  });

  it('offers to retry a failed assignment load before displaying cycle choices', async () => {
    vi.mocked(getProgramCycleAssignments).mockRejectedValueOnce(new Error('Assignments unavailable'));
    openProgramCycles();

    expect(await screen.findByRole('alert')).toHaveTextContent('Assignments unavailable');
    expect(screen.queryByRole('group', { name: 'Assigned cycles' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry assignments' }));
    await waitFor(() => expect(getProgramCycleAssignments).toHaveBeenCalledTimes(2));
    expect(getProgramCycleAssignments).toHaveBeenLastCalledWith({ signal: expect.any(AbortSignal) });
  });

  it('saves the selected cycles and reports the save', async () => {
    vi.mocked(setProgramCycles).mockResolvedValue(undefined);
    const onSaved = openProgramCycles();

    fireEvent.click(await screen.findByLabelText(cycle.title));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(setProgramCycles).toHaveBeenCalledExactlyOnceWith(program.id, [cycle.id]);
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setProgramCycles).mockRejectedValue(new Error('offline'));
    const onSaved = openProgramCycles();

    fireEvent.click(await screen.findByLabelText(cycle.title));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens the cycles editor for the program, and returns its saved callback. */
function openProgramCycles() {
  const onSaved = vi.fn<ProgramCyclesModalProps['onSaved']>().mockResolvedValue(undefined);
  renderOpenModal(ProgramCyclesModal, { program, onSaved });
  return onSaved;
}
