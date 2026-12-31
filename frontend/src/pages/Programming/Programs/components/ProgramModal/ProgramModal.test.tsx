import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getProgramCategoryReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeProgram } from '../../../../../tests/factories/program';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { setProgram } from '../../api/programs.api';
import ProgramModal, { type ProgramModalProps } from './ProgramModal';

vi.mock('../../api/programs.api', () => ({ setProgram: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(),
}));

const program = makeProgram();

describe('ProgramModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCategoryReferences).mockResolvedValue([
      { id: 'session', name: 'Session' },
      { id: 'planning_prep', name: 'Planning / Prep' },
    ]);
  });

  it('saves a new program and hands it back', async () => {
    vi.mocked(setProgram).mockResolvedValue(program);
    const user = userEvent.setup();
    const onSaved = await openProgramModal();

    await user.type(screen.getByLabelText('Program Title'), 'Soft Skills');
    await user.click(screen.getByLabelText('Session'));
    await user.click(screen.getByLabelText('Planning / Prep'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(program));
    expect(setProgram).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'Soft Skills' }), undefined);
  });

  it('saves No as enrollmentRequired false and hands back the edited program', async () => {
    const saved = makeProgram({ enrollmentRequired: false });
    vi.mocked(setProgram).mockResolvedValue(saved);
    const user = userEvent.setup();
    const onSaved = await openProgramModal({ program });

    await user.click(screen.getByRole('combobox', { name: 'Enrollment Required' }));
    await user.click(screen.getByRole('option', { name: 'No' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setProgram).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ enrollmentRequired: false }),
      program.id,
    );
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setProgram).mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    const onSaved = await openProgramModal({ program });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens the editor for a new or saved program once its categories load, and returns its saved callback. */
async function openProgramModal(overrides: Omit<ProgramModalProps, 'onSaved'> = {}) {
  const onSaved = vi.fn<ProgramModalProps['onSaved']>();
  renderOpenModal(ProgramModal, { ...overrides, onSaved });
  await screen.findByLabelText('Session');
  return onSaved;
}
