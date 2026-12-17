import { useMutation } from '@tanstack/react-query';
import Button from '../../Button/Button';
import type { ConfirmAction } from '../types';

export interface UseConfirmModalOptions {
  action: ConfirmAction;
  onClose: () => void;
}

/**
 * Confirms one mounted action; the confirm mutation keeps its failure for retry and its success for feedback.
 * Closes at once after success when the action has no success feedback.
 * @param options - Supplied active action and callback that unmounts the interaction.
 * @example useConfirmModal({ action: deleteAction, onClose: clearAction })
 */
export function useConfirmModal({ action, onClose }: UseConfirmModalOptions) {
  const confirm = useMutation({
    mutationFn: () => action.onConfirm(),
    onSuccess: () => {
      if (!action.successMessage && !action.action) onClose();
    },
  });
  const confirmVariant = action.confirmVariant ?? (action.action === 'delete' ? 'danger' : 'primary');

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant={confirmVariant} onClick={() => confirm.mutate()}>Confirm</Button>
    </>
  );

  return {
    confirm,
    footer,
  };
}
