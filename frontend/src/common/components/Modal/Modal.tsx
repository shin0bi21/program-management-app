import { type KeyboardEvent, type ReactElement, type ReactNode, useEffect, useId, useRef } from 'react';
import Button from '../Button/Button';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import useModalFocusTrap from './hooks/useModalFocusTrap';
import { SUCCESS_MESSAGES, type ModalAction, type SubmitStatus, type SubmitStatusMessages } from './submitStatus';
import './Modal.css';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  formId?: string;
  submitDisabled?: boolean;
  maxWidth?: string;
  status?: SubmitStatus;
  statusMessage?: string;
  statusMessages?: SubmitStatusMessages;
  action?: ModalAction;
  successDelay?: number;
  disableClose?: boolean;
  dismissible?: boolean;
  ariaDescribedBy?: string;
}

/**
 * Displays a dialog that keeps focus inside it and restores focus when it closes.
 * Escape bubbling from content is consumed here; child popups consume their own Escape first.
 * @param props.formId - Renders Cancel and Save actions wired to this form ID when no custom footer is supplied.
 * @param props.submitDisabled - Disables only the built-in Save button, for example while required data loads.
 * @param props.status - Submission feedback; submitting/success block user dismissal and built-in form actions.
 * @param props.statusMessage - Feedback text shown above the dialog content.
 * @param props.statusMessages - Overrides for specific submission phases.
 * @param props.action - Selects the standard success message when no custom success message is supplied.
 * @param props.successDelay - Milliseconds before closing after success (1000); 0 disables it.
 * @param props.disableClose - Blocks the close button, built-in Cancel action, and Escape; callers must also lock custom footers.
 * @param props.dismissible - Whether the close button and Escape dismissal are available.
 * @param props.ariaDescribedBy - ID of an existing element describing the dialog.
 * @param props.onClose - Requests closing; the caller changes isOpen or unmounts the dialog.
 * @example <Modal isOpen title="Edit task" onClose={close} formId="task-form" status={workflow.status}>{form}</Modal>
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  formId,
  submitDisabled = false,
  maxWidth = '500px',
  status = 'idle',
  statusMessage,
  statusMessages,
  action,
  successDelay = 1000,
  disableClose = false,
  dismissible = true,
  ariaDescribedBy,
}: ModalProps): ReactElement | null {
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const titleId = useId();
  const actionsDisabled = status === 'submitting' || status === 'success';
  const closeDisabled = !dismissible || disableClose || actionsDisabled;
  const standardSuccess = status === 'success' && action ? SUCCESS_MESSAGES[action] : undefined;
  const feedbackMessage = status === 'idle' ? undefined : statusMessages?.[status] || standardSuccess || statusMessage;
  const modalFooter = footer ?? (formId ? (
    <>
      <Button type="button" variant="secondary" onClick={onClose} disabled={closeDisabled}>
        Cancel
      </Button>
      <Button type="submit" form={formId} disabled={actionsDisabled || submitDisabled}>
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
            {status === 'submitting' && (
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
          {children}
        </div>
        {modalFooter && (
          <div className="modal-footer">
            {modalFooter}
          </div>
        )}
      </div>
    </div>
  );
}
