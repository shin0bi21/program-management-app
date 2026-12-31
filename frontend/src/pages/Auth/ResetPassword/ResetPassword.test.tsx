import { StrictMode } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetPassword } from '../../../auth/api/auth.api';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import ResetPassword from './ResetPassword';

vi.mock('../../../auth/api/auth.api', () => ({ resetPassword: vi.fn() }));

describe('ResetPassword', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it('disables submission and explains a missing reset token', () => {
    renderPage('/reset-password');

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid or missing reset token.');
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
  });

  it('submits matching passwords and returns to login after the existing success delay', async () => {
    vi.useFakeTimers();
    vi.mocked(resetPassword).mockResolvedValue({ message: 'Password reset' });
    renderPage();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-password' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Reset password' }).closest('form')!));

    expect(screen.getByRole('status')).toHaveTextContent('Password reset successful');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Confirm password')).not.toBeInTheDocument();
    expect(resetPassword).toHaveBeenCalledWith('reset-token', 'new-password');
    expect(screen.queryByText('Login page')).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('cancels the delayed redirect when the user leaves first', async () => {
    vi.useFakeTimers();
    vi.mocked(resetPassword).mockResolvedValue({ message: 'Password reset' });
    renderPage();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-password' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Reset password' }).closest('form')!));

    leaveForForgotPassword();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('Forgot password page')).toBeInTheDocument();
  });

  it('does not redirect when a pending reset finishes after the user leaves', async () => {
    vi.useFakeTimers();
    let resolveReset!: (value: { message: string }) => void;
    vi.mocked(resetPassword).mockReturnValue(new Promise(resolve => { resolveReset = resolve; }));
    renderPage();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-password' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Reset password' }).closest('form')!));

    leaveForForgotPassword();
    await act(async () => resolveReset({ message: 'Password reset' }));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('Forgot password page')).toBeInTheDocument();
  });
});

/**
 * Renders the password recovery page at the supplied URL, with the pages a user can leave it for.
 * @param path - Recovery route with an optional emailed reset token.
 * @example renderPage('/reset-password') // page with the missing-token warning
 */
function renderPage(path = '/reset-password?token=reset-token') {
  return render(
    <StrictMode><MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/login" element={<>Login page <Link to="/forgot-password">Forgot password?</Link></>} />
        <Route path="/forgot-password" element="Forgot password page" />
      </Routes>
    </MemoryRouter></StrictMode>,
  );
}

/**
 * Leaves the reset page through its login link, then moves on from login.
 * @example leaveForForgotPassword() // a late redirect would return to the login page
 */
function leaveForForgotPassword() {
  fireEvent.click(screen.getByRole('link', { name: '← Back to login' }));
  fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
}
