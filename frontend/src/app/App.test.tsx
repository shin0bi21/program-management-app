import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getLastAuthPath, rememberAuthPath } from '../auth/storage';
import App from './App';

const authState = vi.hoisted(() => ({
  user: null as { id: string } | null,
  permissions: [] as string[],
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
vi.mock('../pages/Settings/Account/Account', () => ({ default: () => <h1>My Account</h1> }));
vi.mock('../pages/Auth/Login/Login', () => ({ default: () => <h1>Sign in</h1> }));

describe('Application routes', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.user = { id: 'user-1' };
    authState.loading = false;
    authState.permissions = ['read:sessions', 'read:programs', 'read:homepage'];
    window.history.replaceState(null, '', '/');
  });

  it('keeps the public Programming section available without session access', async () => {
    authState.permissions = [];
    window.history.replaceState(null, '', '/programming');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Homepage' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/programming');
  });

  it.each([
    ['/programming/sessions', 'read:sessions', 'Sessions'],
    ['/programming/programs', 'read:programs', 'Programs'],
    ['/homepage/images', 'read:homepage', 'Images'],
  ])('allows the matching reader to open %s and remembers the visited path', async (path, permission, title) => {
    authState.permissions = [permission];
    window.history.replaceState(null, '', `${path}?tab=1`);

    render(<App />);

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    expect(getLastAuthPath('user-1')).toBe(`${path}?tab=1`);
  });

  it.each([
    ['/programming/sessions', 'read:programs'],
    ['/programming/programs', 'read:sessions'],
    ['/programming/programs/', 'read:sessions'],
    ['/Programming/Programs', 'read:sessions'],
    ['/homepage/images', 'write:homepage'],
  ])('requires the page read permission for %s without overwriting remembered paths', async (path, permission) => {
    rememberAuthPath('user-1', '/settings/account');
    authState.permissions = [permission];
    window.history.replaceState(null, '', path);

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Homepage' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(getLastAuthPath('user-1')).toBe('/settings/account');
  });

  it('allows any authenticated user to open My Account and redirects signed-out visitors to /login', async () => {
    authState.permissions = [];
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
