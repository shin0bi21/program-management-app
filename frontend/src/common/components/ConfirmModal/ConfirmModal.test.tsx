import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { renderOpenModal } from '../../../tests/queryClientTestUtils';
import ConfirmModal from './ConfirmModal';

it('submits the supplied confirmation and defaults delete success feedback', async () => {
  const onConfirm = vi.fn<ComponentProps<typeof ConfirmModal>['onConfirm']>().mockResolvedValue(undefined);
  renderOpenModal(ConfirmModal, {
    title: 'Delete Task',
    message: 'Delete this task?',
    action: 'delete',
    onConfirm,
  });

  expect(screen.getByRole('dialog', { name: 'Delete Task' })).toHaveTextContent('Delete this task?');
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
  expect(await screen.findByRole('status')).toHaveTextContent('Deleted successfully.');
});
