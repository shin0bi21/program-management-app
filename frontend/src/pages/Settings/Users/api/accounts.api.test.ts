// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { revokeAccountInvite, setAccount, toggleAccountStatus } from './accounts.api';
import { apiClient } from '../../../../http/client';

vi.mock('../../../../http/client', () => ({
  apiClient: { post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('accounts API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('posts invite and update payloads to /accounts', () => {
    const input = {
      firstName: 'Sam',
      lastName: 'Staff',
      email: 'sam@example.com',
      role: 'staff' as const,
      programIds: [],
    };

    setAccount(input);
    expect(apiClient.post).toHaveBeenLastCalledWith('/accounts', input);

    setAccount(input, 'account-1');
    expect(apiClient.post).toHaveBeenLastCalledWith('/accounts', { id: 'account-1', ...input });
  });

  it('targets the account endpoint for status toggle and invite revocation', () => {
    toggleAccountStatus('account-1');
    expect(apiClient.patch).toHaveBeenCalledWith('/accounts/account-1');

    revokeAccountInvite('account-1');
    expect(apiClient.delete).toHaveBeenCalledWith('/accounts/account-1');
  });
});
