import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getSession, login } from '../../../auth/api/auth.api';
import { authSession } from '../../../auth/session';
import { rememberAuthPath } from '../../../auth/storage';
import { ApiError } from '../../../http/errors';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import Login from './Login';

vi.mock('../../../auth/api/auth.api', () => ({ getSession: vi.fn(), login: vi.fn(), logout: vi.fn() }));

const user = { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' };
const session = { user, role: 'staff', permissions: [] };

describe('Login', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getSession).mockRejectedValue(new ApiError(401, 'Please sign in to continue.'));
    await authSession.load();
  });

  it('sends an authenticated user to My Account by default', () => {
    authSession.completeSignIn(session);
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/settings/account" element={<div>Account page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Account page')).toBeInTheDocument();
  });

  it('returns an authenticated user to their last visited page', () => {
    authSession.completeSignIn(session);
    rememberAuthPath('user-1', '/programming/sessions?session=session-1');

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/programming/sessions" element={<div>Sessions page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Sessions page')).toBeInTheDocument();
  });

  it('submits valid rendered credentials through the login workflow and restores the saved page', async () => {
    rememberAuthPath('user-1', '/staff/tasks');
    vi.mocked(login).mockResolvedValue(session);
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/staff/tasks" element={<div>Tasks page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'valid-password' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!);
    });
    expect(login).toHaveBeenCalledOnce();
    expect(await screen.findByText('Tasks page')).toBeInTheDocument();
  });
});
