// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { revokeAccountInvite, setAccount, setAccountStatus } from './accounts.api';
import { apiClient } from '../../../../http/client';

vi.mock('../../../../http/client', () => ({
  apiClient: { post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('accounts API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates accounts with POST and replaces saved accounts with PUT', () => {
    const input = {
      firstName: 'Sam',
      lastName: 'Staff',
      email: 'sam@example.com',
      role: 'staff' as const,
      programIds: [],
    };

    setAccount(input);
    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith('/accounts', input);

    setAccount(input, 'account-1');
    expect(apiClient.put).toHaveBeenCalledExactlyOnceWith('/accounts/account-1', input);
  });

  it('sends the requested status and revokes invitations on the account endpoint', () => {
    setAccountStatus('account-1', 'inactive');
    expect(apiClient.patch).toHaveBeenCalledWith('/accounts/account-1/status', { status: 'inactive' });

    revokeAccountInvite('account-1');
    expect(apiClient.delete).toHaveBeenCalledWith('/accounts/account-1');
  });
});
