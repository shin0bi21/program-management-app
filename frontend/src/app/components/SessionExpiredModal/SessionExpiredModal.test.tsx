import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../../../../../backend/src/common/contracts/access.schemas';
import { login, resend2FA, verify2FA } from '../../../auth/api/auth.api';
import { authSession, useAuth } from '../../../auth/session';
import queryClient from '../../../query/queryClient';
import SessionExpiredModal from './SessionExpiredModal';

vi.mock('../../../auth/api/auth.api', () => ({
  getSession: vi.fn(),
  logout: vi.fn(),
  login: vi.fn(),
  verify2FA: vi.fn(),
  resend2FA: vi.fn(),
}));
vi.mock('../../../auth/deviceFingerprint', () => ({
  getDeviceFingerprint: () => 'device-fingerprint',
  getDeviceName: () => 'Test browser',
}));

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
};

describe('SessionExpiredModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    queryClient.clear();
    authSession.completeSignIn(sessionWith('staff'));
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('stays hidden until prompting, re-authenticates in place, updates the role, and resolves waiters', async () => {
    vi.mocked(login).mockResolvedValue(sessionWith('admin'));

    renderModal();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    let pending!: Promise<void>;
    act(() => {
      pending = authSession.requestSignIn();
    });

    const dialog = screen.getByRole('dialog', { name: 'Session Expired' });
    expect(dialog).toHaveAccessibleDescription(
      'Your session has expired. Please enter your password to continue.',
    );
    expect(screen.getByLabelText('Email address')).toHaveValue(user.email);
    expect(screen.getByLabelText('Email address')).toBeDisabled();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: 'Continue' }).closest('form')!);
    });

    await expect(pending).resolves.toBeUndefined();
    expect(login).toHaveBeenCalledWith(user.email, 'correct-password', 'device-fingerprint');
    expect(authSession.getSnapshot().prompting).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Role: admin')).toBeInTheDocument();
  });

  it('transitions from the password step to the shared 2FA verification step with resend', async () => {
    vi.mocked(login).mockResolvedValue({
      message: 'Verification required',
      requiresVerification: true,
      userId: user.id,
    });
    vi.mocked(resend2FA).mockResolvedValue({ message: 'Code sent' });
    vi.mocked(verify2FA).mockResolvedValue(sessionWith('staff'));

    renderModal();
    let pending!: Promise<void>;
    act(() => {
      pending = authSession.requestSignIn();
    });

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    const codeInput = await screen.findByLabelText('Verification code');
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    await waitFor(() => expect(resend2FA).toHaveBeenCalledWith(user.id));

    fireEvent.change(codeInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await expect(pending).resolves.toBeUndefined();
    expect(verify2FA).toHaveBeenCalledWith(
      user.id, '123456', true, 'device-fingerprint', 'Test browser',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

function renderModal() {
  return render(
    <QueryClientProvider client={queryClient}>
      <RoleProbe />
      <SessionExpiredModal />
    </QueryClientProvider>,
  );
}

function RoleProbe() {
  const { role } = useAuth();
  return <p>Role: {role}</p>;
}

function sessionWith(role: UserRole) {
  return { user, role };
}
