import type { PropsWithChildren } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resend2FA, verify2FA } from '../../../../auth/api/auth.api';
import { getLastAuthPath, setAuthData } from '../../../../auth/storage';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { useVerifyPassword } from './useVerifyPassword';

const authLogin = vi.hoisted(() => vi.fn());
const navigate = vi.hoisted(() => vi.fn());

vi.mock('../../../../auth/api/auth.api', () => ({ resend2FA: vi.fn(), verify2FA: vi.fn() }));
vi.mock('../../../../auth/authContext', () => ({
  useAuth: () => ({ login: authLogin }),
}));
vi.mock('../../../../auth/deviceFingerprint', () => ({
  getDeviceFingerprint: () => 'device-fingerprint',
  getDeviceName: () => 'Test Browser',
}));
vi.mock('../../../../auth/storage', () => ({
  getLastAuthPath: vi.fn(),
  setAuthData: vi.fn(),
}));
vi.mock('react-router-dom', async () => ({
  ...await vi.importActual<typeof import('react-router-dom')>('react-router-dom'),
  useNavigate: () => navigate,
}));

const userId = '00000000-0000-4000-8000-000000000001';
const user = {
  id: userId,
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
};

describe('useVerifyPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLastAuthPath).mockReturnValue('/programming/sessions');
  });

  it.each([null, { userId: 42 }, { userId: 'user-1' }, 'invalid context'])(
    'returns to login without resending for verification context %j',
    state => {
      const { result } = renderVerification(state);

      act(() => result.current.resendCode());

      expect(navigate).toHaveBeenCalledWith('/login');
      expect(resend2FA).not.toHaveBeenCalled();
    },
  );

  it('verifies a trusted device, stores auth, and restores the saved route', async () => {
    vi.mocked(verify2FA).mockResolvedValue({ message: 'Login successful', token: 'token', user });
    const { result } = renderVerification({ userId });

    await act(() => result.current.save.mutateAsync({ userId, code: '123456', trustDevice: true }));

    expect(verify2FA).toHaveBeenCalledWith(userId, '123456', true, 'device-fingerprint', 'Test Browser');
    expect(setAuthData).toHaveBeenCalledWith('token', user);
    expect(authLogin).toHaveBeenCalledOnce();
    expect(getLastAuthPath).toHaveBeenCalledWith(userId);
    expect(navigate).toHaveBeenCalledWith('/programming/sessions');
  });

  it('resends the code and starts a new cooldown window', async () => {
    vi.mocked(resend2FA).mockResolvedValue({ message: 'Code sent' });
    const { result } = renderVerification({ userId });

    act(() => result.current.resendCode());

    await waitFor(() => expect(result.current.resendCooldown).toBe(60));
    expect(resend2FA).toHaveBeenCalledExactlyOnceWith(userId);
    expect(result.current.timeRemaining).toBe(300);
  });
});

/**
 * Mounts the hook on the verification route with the supplied navigation state.
 * @example renderVerification({ userId }) // a valid sign-in awaiting its code
 */
function renderVerification(state: unknown) {
  const QueryClientWrapper = createQueryClientWrapper(createTestQueryClient());
  function wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientWrapper>
        <MemoryRouter initialEntries={[{ pathname: '/verify-password', state }]}>
          {children}
        </MemoryRouter>
      </QueryClientWrapper>
    );
  }

  return renderHook(useVerifyPassword, { wrapper });
}
