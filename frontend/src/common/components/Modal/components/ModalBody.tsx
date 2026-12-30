import type { ReactNode } from 'react';
import type { MutationStatus } from '@tanstack/react-query';

import { getErrorMessage } from '../../../../http/errors';
import MessageOverlay from '../../MessageOverlay/MessageOverlay';

export default function ModalBody({ attempt, content, locked, status, error, successMessage }: {
  attempt: number;
  content: ReactNode;
  locked: boolean;
  status: MutationStatus;
  error: unknown;
  successMessage?: string;
}) {
  const message = {
    idle: undefined,
    pending: 'Saving...',
    success: successMessage ?? 'Saved successfully.',
    error: status === 'error' ? getErrorMessage(error, 'Could not save changes.') : undefined,
  }[status];

  return <div className="content">
    {status !== 'idle' && message && <MessageOverlay inline key={attempt} messages={[{ severity: status, message }]} />}
    <div className="modal-body">
      <fieldset className="modal-fields" disabled={locked} aria-busy={status === 'pending'}>{content}</fieldset>
    </div>
  </div>;
}
