import { useId, type KeyboardEvent } from 'react';
import SignInForm from '../../../auth/components/SignInForm/SignInForm';
import { useAuth } from '../../../auth/session';
import FormDescription from '../../../common/components/FormField/FormDescription';
import useModalFocusTrap from '../../../common/components/Modal/hooks/useModalFocusTrap';
import '../../../common/components/Modal/Modal.css';

/**
 * Presents the shared SignInForm in a blocking modal while the auth session is awaiting re-login.
 * @example <SessionExpiredModal />
 */
export default function SessionExpiredModal() {
  const { prompting, user } = useAuth();
  if (!prompting || !user) return null;

  return <SessionExpiredDialog email={user.email} />;
}

function SessionExpiredDialog({ email }: { email: string }) {
  const titleId = useId();
  const descriptionId = useId();
  const containerRef = useModalFocusTrap();

  /** Keeps Escape within the required authentication prompt. */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;

    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className="modal-overlay">
      <div
        ref={containerRef}
        className="modal-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        style={{ maxWidth: '380px' }}
        onKeyDown={handleKeyDown}
      >
        <div className="modal-header"><h2 id={titleId}>Session Expired</h2></div>
        <div className="modal-body">
          <SignInForm
            lockedEmail={email}
            defaultTrustDevice
            submitLabel="Continue"
            submittingLabel="Verifying…"
            description={step => (
              <FormDescription id={descriptionId}>
                {step === 'credentials'
                  ? 'Your session has expired. Please enter your password to continue.'
                  : <>A verification code was sent to <strong>{email}</strong>.</>}
              </FormDescription>
            )}
          />
        </div>
      </div>
    </div>
  );
}
