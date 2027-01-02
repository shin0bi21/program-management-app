import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Link, MemoryRouter, useLocation } from 'react-router';
import AppNavigation from './AppNavigation';

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  logout: vi.fn(),
}));

vi.mock('../../../auth/session', () => ({
  useAuth: () => ({
    isAuthenticated: authState.isAuthenticated,
    logout: authState.logout,
  }),
}));

let openPaths: string[];

describe('AppNavigation', () => {
  beforeEach(() => {
    authState.isAuthenticated = true;
    openPaths = [];
    authState.logout.mockReset();
  });

  it('opens the public homepage when an authenticated user clicks the logo', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/settings/account']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    const homepageButtons = screen.getAllByRole('button', { name: 'Go to homepage' });
    await user.click(homepageButtons[1]);

    expect(screen.getByTestId('current-path')).toHaveTextContent('/');
  });

  it('shows only Settings when no other page can be opened', () => {
    render(
      <MemoryRouter>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    for (const name of ['Homepage', 'Youth', 'Programming', 'Staff', 'Admin']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('shows each Staff destination only when it can be opened', async () => {
    openPaths = ['/staff/tasks'];
    const user = userEvent.setup();

    const { rerender } = render(
      <MemoryRouter>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Staff' }));
    expect(screen.getByRole('menuitem', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Hours' })).not.toBeInTheDocument();

    openPaths = ['/staff/hours'];
    rerender(
      <MemoryRouter>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('menuitem', { name: 'Tasks' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Hours' })).toBeInTheDocument();

    openPaths = [];
    rerender(
      <MemoryRouter>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: 'Staff' })).not.toBeInTheDocument();
  });

  it.each([
    ['Homepage', '/homepage/images'],
    ['Settings', '/settings/account'],
  ])('opens %s directly, marks it active, and closes the mobile sidebar', async (name, path) => {
    openPaths = [path];
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(screen.getByRole('button', { name }));

    expect(screen.getByTestId('current-path')).toHaveTextContent(path);
    expect(screen.getByRole('button', { name })).toHaveClass('active');
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it.each([
    ['Programming', 'Programs', '/programming/programs'],
    ['Programming', 'Sessions', '/programming/sessions'],
    ['Staff', 'Tasks', '/staff/tasks'],
    ['Staff', 'Hours', '/staff/hours'],
    ['Youth', 'Profiles', '/youth/profiles'],
    ['Youth', 'Leads', '/youth/leads'],
    ['Admin', 'Users', '/admin/users'],
  ])('opens %s > %s, marks it active, and closes the menu and mobile sidebar', async (group, page, path) => {
    openPaths = [path];
    const user = userEvent.setup();
    renderAt('/');
    const groupButton = screen.getByRole('button', { name: group });

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(groupButton);
    await user.click(screen.getByRole('menuitem', { name: page }));

    expect(screen.getByTestId('current-path')).toHaveTextContent(path);
    expect(groupButton).toHaveClass('active');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it('marks only the current page active in a menu', async () => {
    openPaths = ['/programming/programs', '/programming/sessions'];
    const user = userEvent.setup();
    renderAt('/programming/programs');

    await user.click(screen.getByRole('button', { name: 'Programming' }));

    expect(screen.getByRole('menuitem', { name: 'Programs' })).toHaveClass('active');
    expect(screen.getByRole('menuitem', { name: 'Sessions' })).not.toHaveClass('active');
  });

  it('keeps one menu open at a time and closes it from its own button', async () => {
    openPaths = ['/staff/hours', '/programming/sessions'];
    const user = userEvent.setup();
    render(<MemoryRouter><AppNavigation canOpen={path => openPaths.includes(path)} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Staff' }));
    expect(screen.getByRole('menuitem', { name: 'Hours' })).toBeInTheDocument();

    const programming = screen.getByRole('button', { name: 'Programming' });
    await user.click(programming);
    expect(screen.getByRole('menuitem', { name: 'Sessions' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Hours' })).not.toBeInTheDocument();

    await user.click(programming);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes an open menu when the page changes from outside the navigation', async () => {
    openPaths = ['/staff/hours'];
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/staff/hours']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <Link to="/settings/account">My account</Link>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Staff' }));

    // A bare click has no pointer press, so only the page change can close the menu.
    fireEvent.click(screen.getByRole('link', { name: 'My account' }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens and dismisses the mobile sidebar through its trigger and backdrop', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AppNavigation canOpen={path => openPaths.includes(path)} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('.sidebar')).toHaveClass('open');

    await user.click(document.querySelector('.sidebar-backdrop') as HTMLElement);
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it('renders public login navigation and the authenticated logout action', async () => {
    const user = userEvent.setup();
    authState.isAuthenticated = false;
    const view = render(
      <MemoryRouter initialEntries={['/']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/login');

    authState.isAuthenticated = true;
    view.rerender(
      <MemoryRouter initialEntries={['/']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Logout' }));
    expect(authState.logout).toHaveBeenCalledOnce();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/login');
  });

  it('keeps the logout button and reports when logging out fails', async () => {
    authState.logout.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<MemoryRouter><AppNavigation canOpen={path => openPaths.includes(path)} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Logout' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Logout failed. Try again');

    await user.click(screen.getByRole('button', { name: 'Logout failed. Try again' }));
    expect(authState.logout).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

/**
 * Opens the navigation at a path, showing that path beside it.
 * @example renderAt('/staff/tasks')
 */
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppNavigation canOpen={candidate => openPaths.includes(candidate)} />
      <CurrentPath />
    </MemoryRouter>,
  );
}

function CurrentPath() {
  return <span data-testid="current-path">{useLocation().pathname}</span>;
}
