import { lazy, Suspense, useEffect, type ReactElement } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, matchPath, useLocation } from 'react-router';
import { hasAccess, type Access } from '../../../backend/src/common/contracts/access.schemas';
import { useAuth } from '../auth/session';
import { rememberAuthPath } from '../auth/storage';
import ModalProvider from '../common/components/Modal/ModalProvider';
import LoadingSpinner from '../common/components/LoadingSpinner/LoadingSpinner';
import PublicHomepage from '../pages/Homepage/PublicHomepage/PublicHomepage';
import { HOMEPAGE_ROUTE_PATHS } from '../pages/Homepage/PublicHomepage/utils/homepageSections';
import AppNavigation from './components/AppNavigation/AppNavigation';
import SessionExpiredModal from './components/SessionExpiredModal/SessionExpiredModal';

const HomepageImages = lazy(() => import('../pages/Homepage/Images/Images'));
const Profiles = lazy(() => import('../pages/Youth/Profiles/Profiles'));
const Leads = lazy(() => import('../pages/Youth/Leads/Leads'));
const Users = lazy(() => import('../pages/Admin/Users/Users'));
const Account = lazy(() => import('../pages/Settings/Account/Account'));
const Programs = lazy(() => import('../pages/Programming/Programs/Programs'));
const Sessions = lazy(() => import('../pages/Programming/Sessions/Sessions'));
const Hours = lazy(() => import('../pages/Staff/Hours/Hours'));
const Tasks = lazy(() => import('../pages/Staff/Tasks/Tasks'));
const Login = lazy(() => import('../pages/Auth/Login/Login'));
const ForgotPassword = lazy(() => import('../pages/Auth/ForgotPassword/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/Auth/ResetPassword/ResetPassword'));

/** Signed-in pages and the access each requires; the route guard and sidebar both read this. */
const PROTECTED_ROUTES: ReadonlyArray<{ path: string; access?: Access; element: ReactElement }> = [
  { path: '/homepage/images', access: 'staff', element: <HomepageImages /> },
  { path: '/youth/profiles', access: 'staff', element: <Profiles /> },
  { path: '/youth/leads', access: 'staff', element: <Leads /> },
  { path: '/settings/account', element: <Account /> },
  { path: '/programming/programs', access: 'staff', element: <Programs /> },
  { path: '/programming/sessions', access: 'staff', element: <Sessions /> },
  { path: '/staff/tasks', access: 'staff', element: <Tasks /> },
  { path: '/staff/hours', access: 'staff', element: <Hours /> },
  { path: '/admin/users', access: 'admin', element: <Users /> },
];

/**
 * Enforces sign-in and each page's access once at the layout boundary, remembers allowed
 * destinations for the signed-in user, and tells the sidebar which pages it may link to.
 */
function AuthenticatedLayout() {
  const { user, role, loading } = useAuth();
  const location = useLocation();

  /** Matches paths as the router does, so case and trailing slashes can't skip the check. */
  const canOpen = (path: string) => {
    const route = PROTECTED_ROUTES.find(candidate => matchPath(candidate.path, path));
    return route !== undefined && (!route.access || hasAccess(role, route.access));
  };
  const allowed = canOpen(location.pathname);

  useEffect(() => {
    if (user && allowed) rememberAuthPath(user.id, `${location.pathname}${location.search}`);
  }, [allowed, user, location.pathname, location.search]);

  if (loading) return <LoadingSpinner label="Loading page…" />;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowed) {
    return <Navigate to="/" replace />;
  }

  return (
    <>
      <AppNavigation canOpen={canOpen} />
      <Outlet />
    </>
  );
}

function App() {
  return (
    // Show the loading page during a page change; otherwise the homepage stays active and scrolling it can cancel the change.
    <BrowserRouter useTransitions={false}>
      <ModalProvider>
        <Suspense fallback={<LoadingSpinner label="Loading page…" />}>
          <Routes>
            {HOMEPAGE_ROUTE_PATHS.map(path => (
              <Route key={path} path={path} element={<PublicHomepage />} />
            ))}
            {/* Shortcuts, not pages: each lands on a protected route, whose guard decides access. */}
            <Route path="/youth" element={<Navigate to="/youth/profiles" replace />} />
            <Route element={<AuthenticatedLayout />}>
              {PROTECTED_ROUTES.map(route => (
                <Route key={route.path} path={route.path} element={route.element} />
              ))}
            </Route>
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            {/* Unknown addresses open My Account, whose guard sends signed-out visitors to Login. */}
            <Route path="*" element={<Navigate to="/settings/account" replace />} />
          </Routes>
        </Suspense>
      </ModalProvider>
      {/* Last, so it covers any dialog already open. */}
      <SessionExpiredModal />
    </BrowserRouter>
  );
}

export default App;
