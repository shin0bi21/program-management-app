import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import { login, resend2FA, verify2FA } from '../../api/auth.api';
import { authSession } from '../../session';
import SignInForm from './SignInForm';

vi.mock('../../api/auth.api', () => ({
  login: vi.fn(),
  verify2FA: vi.fn(),
  resend2FA: vi.fn(),
}));
vi.mock('../../session', () => ({
  authSession: { completeSignIn: vi.fn() },
}));
vi.mock('../../deviceFingerprint', () => ({
  getDeviceFingerprint: () => 'device-fingerprint',
  getDeviceName: () => 'Test Browser',
}));

const userId = '00000000-0000-4000-8000-000000000001';
const user = {
  id: userId,
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
};

describe('SignInForm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('transitions from credentials to 2FA verification, filters non-digits, resends, and completes sign-in', async () => {
    const session = { user, role: 'staff', permissions: [] };
    vi.mocked(login).mockResolvedValue({
      message: 'Verification required',
      requiresVerification: true,
      userId,
    });
    vi.mocked(resend2FA).mockResolvedValue({ message: 'Code sent' });
    vi.mocked(verify2FA).mockResolvedValue(session);

    render(
      <SignInForm
        title={step => <h1>{step === 'credentials' ? 'Sign in' : 'Check your email'}</h1>}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const codeInput = await screen.findByLabelText('Verification code');
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();

    fireEvent.change(codeInput, { target: { value: '12a34' } });
    expect(codeInput).toHaveValue('1234');

    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    expect(await screen.findByRole('status')).toHaveTextContent('New verification code sent to your email');
    expect(resend2FA).toHaveBeenCalledWith(userId);

    fireEvent.change(codeInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByLabelText('Remember this device for 30 days'));
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(authSession.completeSignIn).toHaveBeenCalledWith(session));
    expect(verify2FA).toHaveBeenCalledWith(userId, '123456', true, 'device-fingerprint', 'Test Browser');
  });

  it('allows returning to credentials when email is editable', async () => {
    vi.mocked(login).mockResolvedValue({
      message: 'Verification required',
      requiresVerification: true,
      userId,
    });

    render(<SignInForm />);

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const backButton = await screen.findByRole('button', { name: '← Back to login' });
    fireEvent.click(backButton);

    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
  });
});
