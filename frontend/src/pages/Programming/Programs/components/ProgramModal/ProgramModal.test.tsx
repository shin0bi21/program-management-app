import type { ComponentProps } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import ProgramModal from './ProgramModal';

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
  type: 'youth',
};

it('saves No as enrollmentRequired false', async () => {
  const onSave = vi.fn<ComponentProps<typeof ProgramModal>['onSave']>().mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderWithQueryClient(<ProgramModal target={{ mode: 'edit', program }} onClose={vi.fn()} onSave={onSave} />);

  await user.click(screen.getByRole('button', { name: 'Enrollment Required' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'No' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ enrollmentRequired: false }),
  ));
});

it.each([
  ['12', '', 'Minimum and maximum age must both be provided'],
  ['16', '15', 'Minimum age cannot be greater than maximum age'],
])('rejects the age range %s to %s', async (minAge, maxAge, message) => {
  const onSave = vi.fn<ComponentProps<typeof ProgramModal>['onSave']>();
  const user = userEvent.setup();
  renderWithQueryClient(<ProgramModal target={{ mode: 'edit', program }} onClose={vi.fn()} onSave={onSave} />);

  await user.clear(screen.getByRole('spinbutton', { name: 'Minimum Age' }));
  await user.type(screen.getByRole('spinbutton', { name: 'Minimum Age' }), minAge);
  await user.clear(screen.getByRole('spinbutton', { name: 'Maximum Age' }));
  if (maxAge) await user.type(screen.getByRole('spinbutton', { name: 'Maximum Age' }), maxAge);
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(onSave).not.toHaveBeenCalled();
});
