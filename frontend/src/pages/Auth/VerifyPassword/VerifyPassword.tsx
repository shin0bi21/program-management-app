import { useNavigate } from 'react-router-dom';
import { useVerifyPassword } from './hooks/useVerifyPassword';
import AuthLayout from '../../../common/components/AuthLayout/AuthLayout';
import Button from '../../../common/components/Button/Button';
import { formatTime } from '../../../common/utils/time';
import { getErrorMessage } from '../../../http/errors';
import './VerifyPassword.css';

/**
 * Presents verification and code recovery for the active sign-in.
 * @example <VerifyPassword />
 */
export default function VerifyPassword() {
  const form = useVerifyPassword();
  const navigate = useNavigate();
  const isSubmitting = form.save.isPending;

  const body = (
    <div className="auth-card">
      <h1 className="auth-title">Check your email</h1>

      {form.save.error && <div className="auth-error" role="alert">{getErrorMessage(form.save.error, 'Verification failed')}</div>}
      {form.resend.error && <div className="auth-error" role="alert">{getErrorMessage(form.resend.error, 'Failed to resend code')}</div>}
      {form.resend.isSuccess && <div className="auth-success" role="status">New verification code sent to your email</div>}

      <form onSubmit={form.submit} className="auth-form">
        <div className="form-group">
          <label htmlFor="code">Verification code</label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            disabled={isSubmitting}
            {...form.register('code', {
              onChange: (e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                e.target.value = value;
              },
            })}
          />
          {form.errors.code && (
            <span className="field-error">{form.errors.code.message}</span>
          )}
        </div>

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
        <div className="verify-actions">
          <button
            type="button"
            className="auth-link"
            onClick={form.resendCode}
            disabled={form.resend.isPending || form.resendCooldown > 0}
          >
            {resendLabel(form.resendCooldown, form.resend.isPending)}
          </button>
          <button
            type="button"
            className="auth-link"
            onClick={() => navigate('/login')}
          >
            ← Back to login
          </button>
        </div>
      </div>
    </div>
  );

  return <AuthLayout>{body}</AuthLayout>;
}

function resendLabel(cooldown: number, pending: boolean): string {
  if (cooldown > 0) return `Resend in ${cooldown}s`;
  if (pending) return 'Resending…';
  return 'Resend code';
}
