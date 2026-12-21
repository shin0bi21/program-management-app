import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { getProgramCategoryReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import ProgramModal, { type ProgramModalData } from './ProgramModal';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramCategoryReferences: vi.fn(),
}));

const program: Program = {
  id: 'program-1',
  title: 'Soft Skills',
  description: 'Life skills',
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00',
  defaultEndTime: '19:30',
  categoryIds: ['session', 'planning_prep'],
  type: 'youth',
};

it('saves No as enrollmentRequired false', async () => {
  vi.mocked(getProgramCategoryReferences).mockResolvedValue([
    { id: 'session', name: 'Session' },
    { id: 'planning_prep', name: 'Planning / Prep' },
  ]);
  const onSave = vi.fn<ProgramModalData['onSave']>().mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderOpenModal(ProgramModal, { program, onSave });
  await screen.findByLabelText('Session');

  await user.click(screen.getByRole('button', { name: 'Enrollment Required' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'No' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ enrollmentRequired: false }),
    program,
  ));
});
