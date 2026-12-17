// Scope: verifies the standard confirmation dialog presentation and confirm wiring.
import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import ConfirmModal from './ConfirmModal';

describe('ConfirmModal', () => {
  it('renders nothing without an action', () => {
    render(<ConfirmModal action={null} onClose={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders the action and closes after a successful confirmation', async () => {
    const onConfirm = vi.fn<NonNullable<ComponentProps<typeof ConfirmModal>['action']>['onConfirm']>().mockResolvedValue(undefined);
    const onClose = vi.fn<ComponentProps<typeof ConfirmModal>['onClose']>();

    render(<ConfirmModal
      action={{
        title: 'Delete Task',
        message: 'Delete this task?',
        confirmVariant: 'danger',
        onConfirm,
      }}
      onClose={onClose}
    />);

    expect(screen.getByRole('dialog', { name: 'Delete Task' })).toBeInTheDocument();
    expect(screen.getByText('Delete this task?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
