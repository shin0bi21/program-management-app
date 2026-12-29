import { useId } from 'react';
import Button from '../../../../common/components/Button/Button';
import FormField from '../../../../common/components/FormField/FormField';
import { getErrorMessage } from '../../../../http/errors';
import { useSignIn, type UseSignInOptions } from '../hooks/useSignIn';
import '../SignInForm.css';

interface CredentialsStepProps extends UseSignInOptions {
  submitLabel?: string;
  submittingLabel?: string;
}

/**
 * Credential step for SignInForm; renders editable email on /login or locked email in SessionExpiredModal.
 * @example <CredentialsStep onVerificationRequired={setUserId} />
 */
export default function CredentialsStep({
  lockedEmail,
  onVerificationRequired,
  submitLabel = 'Sign in',
  submittingLabel = 'Signing in…',
}: CredentialsStepProps) {
  const form = useSignIn({ lockedEmail, onVerificationRequired });
  const id = useId();
  const isSubmitting = form.save.isPending;
  const isLockedEmail = lockedEmail !== undefined;
  const fallbackError = isLockedEmail ? 'Incorrect password. Please try again.' : 'Login failed. Please try again.';

  return (
    <>
      {form.save.error && (
        <div className="auth-flow-alert error" role="alert">
          {getErrorMessage(form.save.error, fallbackError)}
        </div>
      )}

      <form onSubmit={form.submit} className="auth-flow-form">
        <FormField id={`${id}-email`} label="Email address" error={isLockedEmail ? undefined : form.errors.email?.message}>
          {isLockedEmail ? (
            <input
              id={`${id}-email`}
              type="email"
              value={lockedEmail}
              disabled
            />
          ) : (
            <input
              id={`${id}-email`}
              type="email"
              autoComplete="email"
              autoFocus
              disabled={isSubmitting}
              {...form.register('email')}
            />
          )}
        </FormField>

        <FormField id={`${id}-password`} label="Password" error={form.errors.password?.message}>
          <input
            id={`${id}-password`}
            type="password"
            autoComplete="current-password"
            autoFocus={isLockedEmail}
            disabled={isSubmitting}
            {...form.register('password')}
          />
        </FormField>

        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </form>
    </>
  );
}
