import { useId, type KeyboardEvent } from 'react';

import FormDescription from '../../../../common/components/FormField/FormDescription';
import useModalFocusTrap from '../../../../common/components/Modal/hooks/useModalFocusTrap';
import '../../../../common/components/Modal/Modal.css';
import PasswordStep from './components/PasswordStep';
import VerificationStep from './components/VerificationStep';
import { useReLogin } from './useReLogin';
import './ReLoginModal.css';

interface ReLoginModalProps {
  onReAuthenticated: () => void;
}

/**
 * Presents the required authentication steps until the coordinator resolves the prompt.
 * @param props.onReAuthenticated - Releases waiting requests after credentials are stored.
 * @example <ReLoginModal onReAuthenticated={complete} />
 */
export default function ReLoginModal({ onReAuthenticated }: ReLoginModalProps) {
  const reLogin = useReLogin({ onReAuthenticated });
  const titleId = useId();
  const descriptionId = useId();
  const containerRef = useModalFocusTrap();

  /** Keeps Escape within the required authentication prompt. */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;

    event.preventDefault();
    event.stopPropagation();
  };

  return <div className="modal-overlay">
    <div
      ref={containerRef}
      className="modal-container relogin-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div className="modal-header"><h2 id={titleId}>Session Expired</h2></div>
      <div className="modal-body">
        <FormDescription id={descriptionId}>
          Your session has expired. Please enter your password to continue.
        </FormDescription>
        {reLogin.step === 'password'
          ? <PasswordStep
            email={reLogin.email}
            error={reLogin.error}
            onSubmit={reLogin.submitPassword}
          />
          : <VerificationStep
            email={reLogin.email}
            error={reLogin.error}
            resending={reLogin.resending}
            onSubmit={reLogin.submitVerification}
            onResend={reLogin.resendVerification}
          />}
      </div>
    </div>
  </div>;
}
