import { Link, Navigate } from 'react-router-dom';
import SignInForm from '../../../auth/components/SignInForm/SignInForm';
import { useAuth } from '../../../auth/session';
import { getLastAuthPath } from '../../../auth/storage';
import AuthLayout from '../../../common/components/AuthLayout/AuthLayout';
import RouteLoading from '../../../common/components/RouteLoading/RouteLoading';

/**
 * Presents sign-in inside the auth page layout; signing in redirects to the user's last page.
 * @example <Login />
 */
export default function Login() {
  const { user, loading } = useAuth();

  if (loading) return <RouteLoading />;

  if (user) {
    return <Navigate to={getLastAuthPath(user.id)} replace />;
  }

  return (
    <AuthLayout>
      <div className="auth-card">
        <SignInForm
          title={step => <h1 className="auth-title">{step === 'credentials' ? 'Sign in' : 'Check your email'}</h1>}
          footer={(
            <div className="auth-links">
              <Link to="/forgot-password" className="auth-link">
                Forgot password?
              </Link>
              <Link to="/" className="auth-link">
                ← Back to home
              </Link>
            </div>
          )}
        />
      </div>
    </AuthLayout>
  );
}
