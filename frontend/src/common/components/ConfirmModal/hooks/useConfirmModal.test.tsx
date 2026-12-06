import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useConfirmModal } from './useConfirmModal';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function ConfirmHarness({
  action,
  onClose,
}: Parameters<typeof useConfirmModal>[0]) {
  const confirmation = useConfirmModal({ action, onClose });

  return <>
    <span data-testid="status">{confirmation.status}</span>
    <span data-testid="message">{confirmation.statusMessage}</span>
    {confirmation.footer}
  </>;
}

describe('useConfirmModal', () => {
  it('disables confirmation controls while pending', async () => {
    const pending = deferred();
    const onConfirm = vi.fn<Parameters<typeof useConfirmModal>[0]['action']['onConfirm']>(() => pending.promise);
    render(<ConfirmHarness
      action={{ title: 'Delete', message: 'Delete?', onConfirm }}
      onClose={vi.fn()}
    />);

    const confirm = screen.getByRole('button', { name: 'Confirm' });
    act(() => {
      fireEvent.click(confirm);
    });

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(confirm).toBeDisabled();
    pending.resolve();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('idle'));
  });

  it('surfaces the current action failure and allows retry', async () => {
    const onConfirm = vi.fn<Parameters<typeof useConfirmModal>[0]['action']['onConfirm']>()
      .mockRejectedValueOnce(new Error('Unable to delete'))
      .mockResolvedValueOnce(undefined);
    const onClose = vi.fn<Parameters<typeof useConfirmModal>[0]['onClose']>();
    render(<ConfirmHarness
      action={{ title: 'Delete', message: 'Delete?', onConfirm }}
      onClose={onClose}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Unable to delete')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['the standard action message', { action: 'delete' as const }, 'Deleted successfully.'],
    ['a custom message over the action message', { action: 'delete' as const, successMessage: 'Invitation revoked' }, 'Invitation revoked'],
  ])('exposes %s for the modal-owned delayed close', async (_case, feedback, expected) => {
    const onClose = vi.fn<Parameters<typeof useConfirmModal>[0]['onClose']>();
    render(<ConfirmHarness
      action={{
        title: 'Delete',
        message: 'Delete?',
        ...feedback,
        onConfirm: vi.fn().mockResolvedValue(undefined),
      }}
      onClose={onClose}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('success'));
    expect(screen.getByTestId('message')).toHaveTextContent(expected);
    expect(onClose).not.toHaveBeenCalled();
  });
  it.each([
    ['delete actions', { action: 'delete' as const }, true],
    ['other actions', {}, false],
    ['an explicit variant over the delete default', { action: 'delete' as const, confirmVariant: 'primary' as const }, false],
  ])('styles confirmation as destructive for %s', (_case, options, destructive) => {
    render(<ConfirmHarness
      action={{ title: 'Confirm', message: 'Continue?', ...options, onConfirm: vi.fn().mockResolvedValue(undefined) }}
      onClose={vi.fn()}
    />);

    const confirm = screen.getByRole('button', { name: 'Confirm' });
    if (destructive) expect(confirm).toHaveClass('btn--danger');
    else expect(confirm).not.toHaveClass('btn--danger');
  });
});
