import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Account } from '../../../../../../../backend/src/features/settings/accounts/contracts/account.schemas';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../../api/accounts.api';
import { setYouth } from '../../../../Youth/api/youth.api';
import useAccountActions from './useAccountActions';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';

vi.mock('../../api/accounts.api', () => ({
  revokeAccountInvite: vi.fn(),
  setAccount: vi.fn(),
  setAccountStatus: vi.fn(),
}));
vi.mock('../../../../Youth/api/youth.api', () => ({ setYouth: vi.fn() }));

const account: Account = {
  id: 'admin-1',
  firstName: 'Alice',
  lastName: 'Admin',
  email: 'alice@example.com',
  role: 'admin',
  status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  programIds: [],
};
const tableQueryKey = ['accounts', 'table'] as const;

describe('useAccountActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens and closes account and youth invitation workflows', () => {
    const { result } = renderActions();

    act(() => result.current.add());
    expect(result.current.accountModal.target).toEqual({ mode: 'add' });
    act(() => result.current.edit(account));
    expect(result.current.accountModal.target).toEqual({ mode: 'edit', account });
    act(() => result.current.accountModal.close());
    expect(result.current.accountModal.target).toBeNull();

    act(() => result.current.inviteYouth());
    expect(result.current.youthInviteModal.open).toBe(true);
    act(() => result.current.youthInviteModal.close());
    expect(result.current.youthInviteModal.open).toBe(false);
  });

  it('confirms and revokes the selected account invitation', async () => {
    const { result } = renderActions();

    act(() => result.current.revoke(account));
    expect(result.current.confirmation.action).toMatchObject({
      title: 'Revoke Invitation',
      confirmVariant: 'danger',
    });

    await act(() => result.current.confirmation.action!.onConfirm());

    expect(revokeAccountInvite).toHaveBeenCalledWith(account.id);
  });

  it('confirms status changes and refreshes active staff references', async () => {
    const savedAccount = { ...account, status: 'inactive' as const };
    vi.mocked(setAccountStatus).mockResolvedValue(savedAccount);
    const { result, queryClient } = renderActions();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);

    act(() => result.current.setStatus(account, 'inactive'));
    expect(result.current.confirmation.action).toMatchObject({
      title: 'Deactivate Account',
      confirmVariant: 'danger',
    });

    await act(() => result.current.confirmation.action!.onConfirm());

    expect(setAccountStatus).toHaveBeenCalledWith(account.id, 'inactive');
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: tableQueryKey });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.staff('tasks') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.staff('hours') });
  });

  it('confirms activation and sends the active status', async () => {
    vi.mocked(setAccountStatus).mockResolvedValue(account);
    const { result } = renderActions();

    act(() => result.current.setStatus({ ...account, status: 'inactive' }, 'active'));
    expect(result.current.confirmation.action).toMatchObject({
      title: 'Activate Account',
      confirmVariant: 'primary',
    });

    await act(() => result.current.confirmation.action!.onConfirm());

    expect(setAccountStatus).toHaveBeenCalledWith(account.id, 'active');
  });

  it('saves a new staff invitation and invalidates account queries', async () => {
    vi.mocked(setAccount).mockResolvedValue(account);
    const { result, queryClient } = renderActions();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    const input = {
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
      role: 'admin' as const,
      programIds: [],
    };

    act(() => result.current.add());
    await act(() => result.current.accountModal.save(input));

    expect(setAccount).toHaveBeenCalledWith(input);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: tableQueryKey });
  });

  it('saves a youth invitation and invalidates account and youth tables', async () => {
    const { result, queryClient } = renderActions();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    const input = {
      firstName: 'Maya', lastName: 'Lee', email: 'maya@example.com', dateOfBirth: null, addresses: [], contacts: [],
    };

    await act(() => result.current.youthInviteModal.save(input));

    expect(setYouth).toHaveBeenCalledWith(input);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: tableQueryKey });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['youth', 'table'] });
  });

  it('refreshes resource identity and assignment scope after editing an account', async () => {
    vi.mocked(setAccount).mockResolvedValue(account);
    const { result, queryClient } = renderActions();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    const input = {
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
      role: 'admin' as const,
      programIds: [],
    };

    act(() => result.current.edit(account));
    await act(() => result.current.accountModal.save(input));

    expect(setAccount).toHaveBeenCalledWith(input, account.id);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.staff('tasks') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.staff('hours') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.programs('assigned') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referenceDataKeys.sessionScheduling });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: tableQueryKey });
  });
});

/**
 * Mounts account actions with an isolated query cache for the test.
 * @example renderActions() // hook result and the cache it updates
 */
function renderActions() {
  const queryClient = createTestQueryClient();
  return {
    queryClient,
    ...renderHook(() => useAccountActions({ accountTableQueryKey: tableQueryKey }), {
      wrapper: createQueryClientWrapper(queryClient),
    }),
  };
}
