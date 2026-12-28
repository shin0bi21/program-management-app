import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resend2FA, verify2FA } from '../../../auth/api/auth.api';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import VerifyPassword from './VerifyPassword';

const userId = '00000000-0000-4000-8000-000000000001';

const authLogin = vi.hoisted(() => vi.fn());

vi.mock('../../../auth/api/auth.api', () => ({ resend2FA: vi.fn(), verify2FA: vi.fn() }));
vi.mock('../../../auth/authContext', () => ({
  useAuth: () => ({ login: authLogin }),
}));

describe('VerifyPassword', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps only digits in the rendered code input', () => {
    renderPage();

    const code = screen.getByLabelText('Verification code');
    fireEvent.change(code, { target: { value: '12a34' } });

    expect(code).toHaveValue('1234');
  });

  it('wires the rendered resend action to its status message', async () => {
    vi.mocked(resend2FA).mockResolvedValue({ message: 'Code sent' });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'New verification code sent to your email',
    );
    expect(resend2FA).toHaveBeenCalledWith(userId);
  });

  it('submits a valid rendered code through the verification workflow', async () => {
    vi.mocked(verify2FA).mockResolvedValue({
      message: 'Login successful',
      token: 'token',
      user: { id: userId, firstName: 'Test', lastName: 'User', email: 'test@example.com' },
    });
    renderPage();

    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: 'Verify' }).closest('form')!);
    });
    expect(verify2FA).toHaveBeenCalledOnce();
    expect(authLogin).toHaveBeenCalledOnce();
  });
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[{
      pathname: '/verify-password',
      state: { userId },
    }]}
    >
      <VerifyPassword />
    </MemoryRouter>,
  );
}
