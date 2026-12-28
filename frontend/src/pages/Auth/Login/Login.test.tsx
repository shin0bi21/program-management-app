import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { login } from '../../../auth/api/auth.api';
import { rememberAuthPath, setAuthData } from '../../../auth/storage';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import Login from './Login';

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  loading: false,
  login: vi.fn(),
}));

vi.mock('../../../auth/authContext', () => ({
  useAuth: () => authState,
}));
vi.mock('../../../auth/api/auth.api', () => ({ login: vi.fn() }));

describe('Login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    authState.isAuthenticated = true;
    authState.loading = false;
  });

  it('sends an authenticated user to My Account by default', () => {
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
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
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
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

  it('submits valid rendered credentials through the login workflow', async () => {
    authState.isAuthenticated = false;
    vi.mocked(login).mockResolvedValue({
      message: 'Signed in', token: 'token',
      user: { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' },
    });
    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'valid-password' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!);
    });
    expect(login).toHaveBeenCalledOnce();
    expect(authState.login).toHaveBeenCalledOnce();
  });
});
