import { StrictMode } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetPassword } from '../../../auth/api/auth.api';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import ResetPassword from './ResetPassword';

vi.mock('../../../auth/api/auth.api', () => ({ resetPassword: vi.fn() }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async () => ({
  ...await vi.importActual<typeof import('react-router-dom')>('react-router-dom'),
  useNavigate: () => navigate,
}));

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
    expect(navigate).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1000));
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('cancels the delayed redirect when the reset flow unmounts', async () => {
    vi.useFakeTimers();
    vi.mocked(resetPassword).mockResolvedValue({ message: 'Password reset' });
    const view = renderPage();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-password' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Reset password' }).closest('form')!));

    view.unmount();
    act(() => vi.runAllTimers());
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not redirect when a pending reset finishes after unmount', async () => {
    vi.useFakeTimers();
    let resolveReset!: (value: { message: string }) => void;
    vi.mocked(resetPassword).mockReturnValue(new Promise(resolve => { resolveReset = resolve; }));
    const view = renderPage();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-password' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Reset password' }).closest('form')!));

    view.unmount();
    await act(async () => resolveReset({ message: 'Password reset' }));
    act(() => vi.runAllTimers());
    expect(navigate).not.toHaveBeenCalled();
  });
});

/**
 * Renders the password recovery page at the supplied URL.
 * @param path - Recovery route with an optional emailed reset token.
 * @example renderPage('/reset-password') // page with the missing-token warning
 */
function renderPage(path = '/reset-password?token=reset-token') {
  return render(
    <StrictMode><MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ResetPassword />
    </MemoryRouter></StrictMode>,
  );
}
