import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { getProgramCategoryReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeProgram } from '../../../../../tests/factories/program';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import ProgramModal, { type ProgramModalProps } from './ProgramModal';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(),
}));

const program = makeProgram();

it('saves No as enrollmentRequired false', async () => {
  vi.mocked(getProgramCategoryReferences).mockResolvedValue([
    { id: 'session', name: 'Session' },
    { id: 'planning_prep', name: 'Planning / Prep' },
  ]);
  const onSave = vi.fn<ProgramModalProps['onSave']>().mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderOpenModal(ProgramModal, { program, onSave });
  await screen.findByLabelText('Session');

  await user.click(screen.getByRole('combobox', { name: 'Enrollment Required' }));
  await user.click(screen.getByRole('option', { name: 'No' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ enrollmentRequired: false }),
    program,
  ));
});
