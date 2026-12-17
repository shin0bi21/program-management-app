import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import type { MutationStatus } from '@tanstack/react-query';
import Button from '../Button/Button';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import useModalFocusTrap from './hooks/useModalFocusTrap';
import { getErrorMessage } from '../../../http/errors';
import { SUCCESS_MESSAGES, type ModalAction, type SubmitStatusMessages } from './submitStatus';
import './Modal.css';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  formId?: string;
  maxWidth?: string;
  save?: { status: MutationStatus; error: unknown };
  statusMessage?: string;
  statusMessages?: SubmitStatusMessages;
  action?: ModalAction;
  successDelay?: number;
  dismissible?: boolean;
  ariaDescribedBy?: string;
}

/**
 * Displays a dialog that keeps focus inside it and restores focus when it closes.
 * Escape bubbling from content is consumed here; child popups consume their own Escape first.
 * @param props.formId - Renders Cancel and Save actions wired to this form ID when no custom footer is supplied.
 * @param props.save - The dialog's save mutation (its useMutation result); pending/success lock every field, footer action and dismissal, and its error shows with statusMessages.error as the fallback.
 * @param props.statusMessage - Feedback text shown above the dialog content.
 * @param props.statusMessages - Overrides for specific submission phases.
 * @param props.action - Selects the standard success message when no custom success message is supplied.
 * @param props.successDelay - Milliseconds before closing after success (1000); 0 disables it.
 * @param props.dismissible - Whether the close button and Escape dismissal are available.
 * @param props.ariaDescribedBy - ID of an existing element describing the dialog.
 * @param props.onClose - Requests closing; the caller changes isOpen or unmounts the dialog.
 * @example <Modal isOpen title="Edit task" onClose={close} formId="task-form" save={form.save} statusMessages={form.statusMessages}>{fields}</Modal>
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  formId,
  maxWidth = '500px',
  save,
  statusMessage,
  statusMessages,
  action,
  successDelay = 1000,
  dismissible = true,
  ariaDescribedBy,
}: ModalProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const titleId = useId();
  const status = save?.status ?? 'idle';
  const locked = status === 'pending' || status === 'success';
  const closeDisabled = !dismissible || locked;
  const standardSuccess = status === 'success' && action ? SUCCESS_MESSAGES[action] : undefined;
  let feedbackMessage: string | undefined;
  if (status === 'error' && save?.error) feedbackMessage = getErrorMessage(save.error, statusMessages?.error);
  else if (status !== 'idle') feedbackMessage = statusMessages?.[status] || standardSuccess || statusMessage;
  const modalFooter = footer ?? (formId ? (
    <>
      <Button type="button" variant="secondary" onClick={onClose} disabled={closeDisabled}>
        Cancel
      </Button>
      <Button type="submit" form={formId}>
        Save
      </Button>
    </>
  ) : undefined);

  // Use the latest close callback without restarting the success countdown.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const containerRef = useModalFocusTrap({ isOpen });

  useEffect(() => {
    if (isOpen && status === 'success' && successDelay > 0) {
      timerRef.current = setTimeout(() => onCloseRef.current(), successDelay);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isOpen, status, successDelay]);

  /**
   * Consumes Escape at this dialog, including while dismissal is locked.
   * @example A locked child modal keeps Escape from closing its enclosing modal.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;

    event.preventDefault();
    event.stopPropagation();
    if (!closeDisabled) onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div
        ref={containerRef}
        onKeyDown={handleKeyDown}
        className="modal-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={ariaDescribedBy}
        tabIndex={-1}
        style={{ maxWidth }}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          {dismissible && (
            <button
              type="button"
              className="modal-close"
              aria-label="Close"
              onClick={onClose}
              disabled={closeDisabled}
            >
              &times;
            </button>
          )}
        </div>

        {status !== 'idle' && (
          <div className={`modal-status modal-status-${status}`} role={status === 'error' ? 'alert' : 'status'}>
            {status === 'pending' && (
              <div className="modal-status-content">
                <LoadingSpinner size="sm" />
                <span>{feedbackMessage || 'Submitting...'}</span>
              </div>
            )}
            {status === 'success' && (
              <div className="modal-status-content">
                <span className="modal-status-icon">✓</span>
                <span>{feedbackMessage || 'Success!'}</span>
              </div>
            )}
            {status === 'error' && feedbackMessage && (
              <div className="modal-status-content">
                <span className="modal-status-icon">✕</span>
                <span>{feedbackMessage}</span>
              </div>
            )}
          </div>
        )}

        <div className="modal-body">
          <fieldset className="modal-fields" disabled={locked} aria-busy={status === 'pending'}>
            {children}
          </fieldset>
        </div>
        {modalFooter && (
          <fieldset className="modal-footer" disabled={locked}>
            {modalFooter}
          </fieldset>
        )}
      </div>
    </div>
  );
}
