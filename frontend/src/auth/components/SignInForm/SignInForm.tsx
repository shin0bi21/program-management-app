import { useState, type ReactNode } from 'react';
import CredentialsStep from './components/CredentialsStep';
import VerificationStep from './components/VerificationStep';

type SignInStep = 'credentials' | 'verify';

interface SignInFormProps {
  lockedEmail?: string;
  defaultTrustDevice?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  title?: (step: SignInStep) => ReactNode;
  description?: (step: SignInStep) => ReactNode;
  footer?: ReactNode;
}

/**
 * Owns the shared two-step sign-in form (credentials → 2FA verification) used by both /login and SessionExpiredModal.
 * @param props.lockedEmail - Fixes and disables the email field for in-place re-authentication.
 * @example <SignInForm submitLabel="Continue" />
 */
export default function SignInForm({
  lockedEmail,
  defaultTrustDevice = false,
  submitLabel,
  submittingLabel,
  title,
  description,
  footer,
}: SignInFormProps) {
  const [verificationUserId, setVerificationUserId] = useState<string | null>(null);
  const step: SignInStep = verificationUserId ? 'verify' : 'credentials';

  return (
    <>
      {title?.(step)}
      {description?.(step)}
      {!verificationUserId ? (
        <>
          <CredentialsStep
            lockedEmail={lockedEmail}
            submitLabel={submitLabel}
            submittingLabel={submittingLabel}
            onVerificationRequired={setVerificationUserId}
          />
          {footer}
        </>
      ) : (
        <VerificationStep
          userId={verificationUserId}
          defaultTrustDevice={defaultTrustDevice}
          onBack={lockedEmail === undefined ? () => setVerificationUserId(null) : undefined}
        />
      )}
    </>
  );
}
