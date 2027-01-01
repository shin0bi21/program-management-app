import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../../../backend/src/common/contracts/access.schemas';
import { getLastAuthPath, rememberAuthPath } from '../auth/storage';
import App from './App';

const authState = vi.hoisted(() => ({
  user: null as { id: string } | null,
  role: 'staff' as UserRole,
  loading: false,
}));

vi.mock('../auth/session', () => ({
  useAuth: () => ({ ...authState }),
}));
vi.mock('./components/AppNavigation/AppNavigation', () => ({ default: () => null }));
vi.mock('./components/SessionExpiredModal/SessionExpiredModal', () => ({ default: () => <div role="dialog" /> }));
vi.mock('../pages/Homepage/PublicHomepage/PublicHomepage', () => ({ default: () => <h1>Homepage</h1> }));
vi.mock('../pages/Programming/Sessions/Sessions', () => ({ default: () => <h1>Sessions</h1> }));
vi.mock('../pages/Programming/Programs/Programs', () => ({ default: () => <h1>Programs</h1> }));
vi.mock('../pages/Homepage/Images/Images', () => ({ default: () => <h1>Images</h1> }));
vi.mock('../pages/Admin/Users/Users', () => ({ default: () => <h1>Users</h1> }));
vi.mock('../pages/Settings/Account/Account', () => ({ default: () => <h1>My Account</h1> }));
vi.mock('../pages/Auth/Login/Login', () => ({ default: () => <h1>Sign in</h1> }));

describe('Application routes', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.user = { id: 'user-1' };
    authState.loading = false;
    authState.role = 'staff';
    window.history.replaceState(null, '', '/');
  });

  it('keeps the public Programming section available without staff access', async () => {
    authState.role = 'youth';
    window.history.replaceState(null, '', '/programming');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Homepage' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/programming');
  });

  it.each([
    ['staff', '/programming/sessions', 'Sessions'],
    ['staff', '/homepage/images', 'Images'],
    ['admin', '/programming/programs', 'Programs'],
    ['admin', '/admin/users', 'Users'],
  ] as const)('lets %s open %s and remembers the visited path', async (role, path, title) => {
    authState.role = role;
    window.history.replaceState(null, '', `${path}?tab=1`);

    render(<App />);

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    expect(getLastAuthPath('user-1')).toBe(`${path}?tab=1`);
  });

  it.each([
    ['youth', '/programming/sessions'],
    ['staff', '/admin/users'],
    ['staff', '/admin/users/'],
    ['staff', '/Admin/Users'],
  ] as const)('keeps %s out of %s without overwriting remembered paths', async (role, path) => {
    rememberAuthPath('user-1', '/settings/account');
    authState.role = role;
    window.history.replaceState(null, '', path);

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Homepage' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(getLastAuthPath('user-1')).toBe('/settings/account');
  });

  it('allows any authenticated user to open My Account and redirects signed-out visitors to /login', async () => {
    authState.role = 'youth';
    window.history.replaceState(null, '', '/settings/account');

    const view = render(<App />);
    expect(await screen.findByRole('heading', { name: 'My Account' })).toBeInTheDocument();

    view.unmount();
    authState.user = null;
    window.history.replaceState(null, '', '/settings/account');

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  it('waits for the session check before deciding whether to show the page or Login', () => {
    authState.user = null;
    authState.loading = true;
    window.history.replaceState(null, '', '/settings/account');

    render(<App />);

    expect(window.location.pathname).toBe('/settings/account');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('renders the session prompt after the page so it covers open dialogs', async () => {
    window.history.replaceState(null, '', '/settings/account');

    render(<App />);

    const page = await screen.findByRole('heading', { name: 'My Account' });
    expect(page.compareDocumentPosition(screen.getByRole('dialog'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
