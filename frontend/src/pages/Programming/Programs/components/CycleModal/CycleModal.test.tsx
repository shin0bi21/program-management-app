import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgramCycle } from '../../api/cycles.api';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import CycleModal from './CycleModal';

vi.mock('../../api/cycles.api', () => ({ setProgramCycle: vi.fn() }));

const programs = [{ id: 'program-1', title: 'Skills' }];

const modalProps = {
  assignments: [{ programId: 'program-1', cycleId: 'cycle-1' }] as import('../../types').ProgramCycleAssignment[],
  assignmentsReady: true,
  assignmentsError: '',
  onRetryAssignments: vi.fn(),
  programsReady: true,
  programsError: '',
  onRetryPrograms: vi.fn(),
};

const cycle: CycleReference = {
  id: 'cycle-1', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2027-01-31', state: 'upcoming',
};

describe('CycleModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('submits the create form', async () => {
    const user = userEvent.setup();
    vi.mocked(setProgramCycle).mockResolvedValue({ cycle, updatedProgramCycles: [], removedProgramCycles: [] });
    const onSaved = vi.fn().mockResolvedValue(undefined);
    render(<CycleModal {...modalProps} programs={programs} isOpen cycle={null} onClose={vi.fn()} onSaved={onSaved} />);

    await user.type(screen.getByRole('textbox', { name: 'Cycle Title' }), 'Fall 2026');
    await user.type(screen.getByLabelText('Starts on'), '2026-09-01');
    await user.type(screen.getByLabelText('Ends on'), '2027-01-31');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(setProgramCycle).toHaveBeenCalledWith({
      title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2027-01-31', programIds: [],
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  });

  it('renders existing cycle fields and the edit submit action', async () => {
    const user = userEvent.setup();
    vi.mocked(setProgramCycle).mockResolvedValue({ cycle, updatedProgramCycles: [], removedProgramCycles: [] });
    render(<CycleModal {...modalProps} programs={programs} isOpen cycle={cycle} onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByRole('textbox', { name: 'Cycle Title' })).toHaveValue('Fall 2026');
    expect(screen.getByLabelText('Starts on')).toHaveValue('2026-09-01');
    expect(screen.getByLabelText('Ends on')).toHaveValue('2027-01-31');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(setProgramCycle).toHaveBeenCalledWith({
      title: cycle.title, startsOn: cycle.startsOn, endsOn: cycle.endsOn, programIds: ['program-1'],
    }, cycle.id);
  });

});
