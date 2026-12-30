import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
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

  it('shows only Settings in application navigation for youth', () => {
    openPaths = [];
    render(
      <MemoryRouter>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: 'Homepage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Admin' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).not.toHaveAttribute('aria-haspopup');
    expect(screen.queryByRole('button', { name: 'Youth' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Schools' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leads' })).not.toBeInTheDocument();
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

  it('uses the canonical Hours URL from Staff navigation', async () => {
    openPaths = ['/staff/hours'];
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/staff/tasks']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Staff' }));
    await user.click(screen.getByRole('menuitem', { name: 'Hours' }));

    expect(screen.getByTestId('current-path')).toHaveTextContent('/staff/hours');
  });

  it('opens Youth profiles directly and closes the mobile sidebar', async () => {
    openPaths = ['/youth/profiles'];
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/settings/account']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    const youth = screen.getByRole('button', { name: 'Youth' });
    expect(youth).not.toHaveAttribute('aria-haspopup');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(youth);

    expect(screen.getByTestId('current-path')).toHaveTextContent('/youth/profiles');
    expect(youth).toHaveClass('active');
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it('shows Programs independently of Sessions', async () => {
    openPaths = ['/programming/programs'];
    const user = userEvent.setup();

    render(<MemoryRouter><AppNavigation canOpen={path => openPaths.includes(path)} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Programming' }));
    expect(screen.getByRole('menuitem', { name: 'Programs' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Sessions' })).not.toBeInTheDocument();
  });

  it('opens Programs from Programming', async () => {
    openPaths = ['/programming/programs', '/programming/sessions'];
    const user = userEvent.setup();

    render(<MemoryRouter><AppNavigation canOpen={path => openPaths.includes(path)} /><CurrentPath /></MemoryRouter>);

    const programming = screen.getByRole('button', { name: 'Programming' });
    await user.click(programming);
    await user.click(screen.getByRole('menuitem', { name: 'Programs' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/programming/programs');

    await user.click(programming);
    expect(screen.getByRole('menuitem', { name: 'Programs' })).toHaveClass('active');
    expect(screen.getByRole('menuitem', { name: 'Sessions' })).not.toHaveClass('active');
  });

  it('opens Sessions from Programming and closes the mobile sidebar', async () => {
    openPaths = ['/programming/sessions'];
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/staff/hours']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    const programming = screen.getByRole('button', { name: 'Programming' });
    expect(programming).toHaveAttribute('aria-haspopup', 'menu');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(programming);
    expect(screen.queryByRole('menuitem', { name: 'Programs' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Sessions' }));

    expect(screen.getByTestId('current-path')).toHaveTextContent('/programming/sessions');
    expect(programming).toHaveClass('active');
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it('shows Leads as top-level navigation for users who may open it', async () => {
    openPaths = ['/leads/external'];
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/leads/external']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Leads' }));
    expect(screen.getByRole('menuitem', { name: 'External Leads' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Internal Leads' })).toBeInTheDocument();
  });

  it('opens image management directly from Homepage and closes the mobile sidebar', async () => {
    openPaths = ['/homepage/images'];
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/settings/account']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(screen.getByRole('button', { name: 'Homepage' }));

    expect(screen.getByTestId('current-path')).toHaveTextContent('/homepage/images');
    expect(screen.getByRole('button', { name: 'Homepage' })).toHaveClass('active');
    expect(document.querySelector('.sidebar')).not.toHaveClass('open');
  });

  it('opens Users from Admin navigation when the user may open it', async () => {
    openPaths = ['/admin/users'];
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/settings/account']}>
        <AppNavigation canOpen={path => openPaths.includes(path)} />
        <CurrentPath />
      </MemoryRouter>,
    );

    const admin = screen.getByRole('button', { name: 'Admin' });
    expect(admin).toHaveAttribute('aria-haspopup', 'menu');

    await user.click(admin);
    await user.click(screen.getByRole('menuitem', { name: 'Users' }));

    expect(screen.getByTestId('current-path')).toHaveTextContent('/admin/users');
    expect(admin).toHaveClass('active');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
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

function CurrentPath() {
  return <span data-testid="current-path">{useLocation().pathname}</span>;
}
