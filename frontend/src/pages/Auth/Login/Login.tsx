import { Link, Navigate } from 'react-router-dom';
import { useLogin } from './hooks/useLogin';
import { useAuth } from '../../../auth/authContext';
import AuthLayout from '../../../common/components/AuthLayout/AuthLayout';
import Button from '../../../common/components/Button/Button';
import { getLastAuthPath, getUser } from '../../../auth/storage';
import { getErrorMessage } from '../../../http/errors';

/**
 * Presents sign-in and redirects authenticated users.
 * @example <Login />
 */
export default function Login() {
  const { isAuthenticated, loading } = useAuth();
  const form = useLogin();
  const isSubmitting = form.save.isPending;
  if (!loading && isAuthenticated) {
    return <Navigate to={getLastAuthPath(getUser()?.id)} replace />;
  }

  const body = (
    <div className="auth-card">
      <h1 className="auth-title">Sign in</h1>

      {form.save.error && (
        <div className="auth-error" role="alert">
          {getErrorMessage(form.save.error, 'Login failed. Please try again.')}
        </div>
      )}

      <form onSubmit={form.submit} className="auth-form">
        <div className="form-group">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            disabled={isSubmitting}
            {...form.register('email')}
          />
          {form.errors.email && (
            <span className="field-error">{form.errors.email.message}</span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            disabled={isSubmitting}
            {...form.register('password')}
          />
          {form.errors.password && (
            <span className="field-error">{form.errors.password.message}</span>
          )}
        </div>

        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="auth-links">
        <Link to="/forgot-password" className="auth-link">
          Forgot password?
        </Link>
        <Link to="/" className="auth-link">
          ← Back to home
        </Link>
      </div>
    </div>
  );

  return <AuthLayout>{body}</AuthLayout>;
}
