import Button from '../../../../common/components/Button/Button';
import FormField from '../../../../common/components/FormField/FormField';
import { formatTime } from '../../../../common/utils/time';
import { getErrorMessage } from '../../../../http/errors';
import { useTwoFactorVerification, type UseTwoFactorVerificationOptions } from '../hooks/useTwoFactorVerification';
import '../SignInForm.css';

interface VerificationStepProps extends UseTwoFactorVerificationOptions {
  onBack?: () => void;
}

/**
 * Two-factor verification step for SignInForm across /login and SessionExpiredModal.
 * @param props.onBack - Optional handler for returning to the credentials step on /login.
 * @example <VerificationStep userId={userId} />
 */
export default function VerificationStep({
  userId,
  defaultTrustDevice,
  onBack,
}: VerificationStepProps) {
  const form = useTwoFactorVerification({ userId, defaultTrustDevice });
  const isSubmitting = form.save.isPending;

  return (
    <>
      {form.save.error && (
        <div className="auth-flow-alert error" role="alert">
          {getErrorMessage(form.save.error, 'Verification failed')}
        </div>
      )}
      {form.resend.error && (
        <div className="auth-flow-alert error" role="alert">
          {getErrorMessage(form.resend.error, 'Failed to resend code')}
        </div>
      )}
      {form.resend.isSuccess && (
        <div className="auth-flow-alert success" role="status">
          New verification code sent to your email
        </div>
      )}

      <form onSubmit={form.submit} className="auth-flow-form">
        <FormField id="code" label="Verification code" error={form.errors.code?.message}>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            disabled={isSubmitting}
            {...form.register('code', {
              onChange: (event) => {
                event.target.value = event.target.value.replace(/\D/g, '').slice(0, 6);
              },
            })}
          />
        </FormField>

        <label className="verify-checkbox">
          <input type="checkbox" {...form.register('trustDevice')} />
          <span>Remember this device for 30 days</span>
        </label>

        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting ? 'Verifying…' : 'Verify'}
        </Button>
      </form>

      <div className="verify-footer">
        <p className="verify-timer">
          {form.timeRemaining > 0
            ? `Code expires in ${formatTime(form.timeRemaining)}`
            : <span className="expired">Code has expired</span>}
        </p>
        <div className={`verify-actions${onBack ? '' : ' centered'}`}>
          <button
            type="button"
            className="auth-flow-link"
            onClick={form.resendCode}
            disabled={form.resend.isPending || form.resendCooldown > 0}
          >
            {resendLabel(form.resendCooldown, form.resend.isPending)}
          </button>
          {onBack && (
            <button type="button" className="auth-flow-link" onClick={onBack}>
              ← Back to login
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** Formats the resend action label across cooldown and request states. */
function resendLabel(cooldown: number, pending: boolean): string {
  if (cooldown > 0) return `Resend in ${cooldown}s`;
  if (pending) return 'Resending…';
  return 'Resend code';
}
