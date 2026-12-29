import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberAuthPath } from '../../../../../auth/storage';
import PublicTopBar from './PublicTopBar';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock('../../../../../auth/session', () => ({
  useAuth: () => auth,
}));

describe('PublicTopBar', () => {
  beforeEach(() => {
    auth.user = null;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('scrolls the existing homepage route back to the hero, just below the top bar', async () => {
    const user = userEvent.setup();
    const hero = document.createElement('section');
    hero.id = 'home';
    vi.spyOn(hero, 'getBoundingClientRect').mockReturnValue({ top: -400 } as DOMRect);
    document.body.appendChild(hero);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    renderTopBar();
    await user.click(screen.getByRole('link', { name: 'Be Original Youth Group' }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 48, behavior: 'smooth' });
    hero.remove();
  });

  it('takes signed-out visitors to Login', async () => {
    const user = userEvent.setup();
    renderTopBar();

    const link = screen.getByRole('link', { name: 'Login' });
    expect(link).toHaveAttribute('href', '/login');
    await user.click(link);
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('takes authenticated visitors to My Account by default when no last page is saved', async () => {
    auth.user = { id: 'user-1' };
    const user = userEvent.setup();
    renderTopBar();

    const link = screen.getByRole('link', { name: 'My Account' });
    expect(link).toHaveAttribute('href', '/settings/account');
    await user.click(link);
    expect(screen.getByText('Account page')).toBeInTheDocument();
  });

  it('returns authenticated visitors to their remembered last page on this device', async () => {
    auth.user = { id: 'user-1' };
    rememberAuthPath('user-1', '/staff/tasks?view=table');
    const user = userEvent.setup();
    renderTopBar();

    const link = screen.getByRole('link', { name: 'My Account' });
    expect(link).toHaveAttribute('href', '/staff/tasks?view=table');
    await user.click(link);
    expect(screen.getByText('Tasks page')).toBeInTheDocument();
  });

  it('does not leak another user’s remembered last page', () => {
    auth.user = { id: 'user-2' };
    rememberAuthPath('user-1', '/staff/tasks');
    renderTopBar();

    expect(screen.getByRole('link', { name: 'My Account' })).toHaveAttribute('href', '/settings/account');
  });

  it('highlights only the section represented by the current URL', async () => {
    const user = userEvent.setup();
    renderTopBar('/sign-up');

    const desktopSignUp = screen.getByRole('link', { name: 'Sign Up' });
    expect(desktopSignUp).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Programming' })).not.toHaveAttribute('aria-current');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const mobileSignUp = screen.getByRole('menuitem', { name: 'Sign Up' });
    expect(mobileSignUp).toHaveAttribute('aria-current', 'page');
  });

  it('leaves section links and the logo unhighlighted on the hero URL', () => {
    renderTopBar();

    for (const link of screen.getAllByRole('link')) {
      expect(link).not.toHaveAttribute('aria-current');
    }
  });
});

function renderTopBar(initialPath = '/') {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="*" element={<PublicTopBar />} />
        <Route path="/login" element={<div>Login page</div>} />
        <Route path="/settings/account" element={<div>Account page</div>} />
        <Route path="/staff/tasks" element={<div>Tasks page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}
