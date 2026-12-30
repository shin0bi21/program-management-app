import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeAccount } from '../../../../../tests/factories/account';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../../api/accounts.api';
import { setYouth } from '../../../../Youth/api/youth.api';
import type ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { AccountModalProps } from '../../components/AccountModal/AccountModal';
import type { YouthModalProps } from '../../../../Youth/components/YouthModal/YouthModal';
import useAccountActions from './useAccountActions';

type AccountActionsOptions = Parameters<typeof useAccountActions>[0];

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/accounts.api', () => ({
  revokeAccountInvite: vi.fn(),
  setAccount: vi.fn(),
  setAccountStatus: vi.fn(),
}));
vi.mock('../../../../Youth/api/youth.api', () => ({ setYouth: vi.fn() }));

const account = makeAccount();
const tableQueryKey = ['accounts', 'table'] as const;

describe('useAccountActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves a new staff invitation and reloads the account table', async () => {
    vi.mocked(setAccount).mockResolvedValue(account);
    const { result, queryClient } = renderActions();
    const input = {
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
      role: 'admin' as const,
      programIds: [],
    };

    act(() => result.current.add());
    const modal = openModal.mock.lastCall?.[1] as AccountModalProps;
    await act(() => modal.onSave(input));

    expect(setAccount).toHaveBeenCalledWith(input);
    expect(readTable(queryClient, tableQueryKey).reloading).toBe(true);
  });

  it('saves a youth invitation and reloads the account table', async () => {
    const { result, queryClient } = renderActions();
    const input = {
      firstName: 'Maya', lastName: 'Lee', email: 'maya@example.com', dateOfBirth: null, addresses: [], contacts: [],
    };

    act(() => result.current.inviteYouth());
    const modal = openModal.mock.lastCall?.[1] as Extract<YouthModalProps, { mode?: 'full' }>;
    expect(modal.inviteYouth).toBe(true);
    await act(() => modal.onSave(input));

    expect(setYouth).toHaveBeenCalledWith(input);
    expect(readTable(queryClient, tableQueryKey).reloading).toBe(true);
  });

  it('updates the row and selected account after saving an edited account', async () => {
    const savedAccount = { ...account, firstName: 'Alicia' };
    vi.mocked(setAccount).mockResolvedValue(savedAccount);
    const { result, queryClient, onAccountSynced } = renderActions();
    const input = {
      firstName: savedAccount.firstName,
      lastName: account.lastName,
      email: account.email,
      role: 'admin' as const,
      programIds: [],
    };

    act(() => result.current.edit(account));
    const modal = openModal.mock.lastCall?.[1] as AccountModalProps;
    await act(() => modal.onSave(input));

    expect(setAccount).toHaveBeenCalledWith(input, account.id);
    expect(readTable(queryClient, tableQueryKey)).toEqual({ rows: [savedAccount], reloading: false });
    expect(onAccountSynced).toHaveBeenCalledWith(savedAccount);
  });

  it('confirms activation and sends the active status', async () => {
    vi.mocked(setAccountStatus).mockResolvedValue(account);
    const { result } = renderActions();

    act(() => result.current.setStatus({ ...account, status: 'inactive' }, 'active'));
    const action = openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>;
    expect(action).toMatchObject({
      title: 'Activate Account',
      confirmVariant: 'primary',
    });

    await act(() => action.onConfirm());

    expect(setAccountStatus).toHaveBeenCalledWith(account.id, 'active');
  });

  it('updates the row and selected account after confirming deactivation', async () => {
    const savedAccount = { ...account, status: 'inactive' as const };
    vi.mocked(setAccountStatus).mockResolvedValue(savedAccount);
    const { result, queryClient, onAccountSynced } = renderActions();

    act(() => result.current.setStatus(account, 'inactive'));
    const action = openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>;
    expect(action).toMatchObject({
      title: 'Deactivate Account',
      confirmVariant: 'danger',
    });

    await act(() => action.onConfirm());

    expect(setAccountStatus).toHaveBeenCalledWith(account.id, 'inactive');
    expect(readTable(queryClient, tableQueryKey)).toEqual({ rows: [savedAccount], reloading: false });
    expect(onAccountSynced).toHaveBeenCalledWith(savedAccount);
  });

  it('removes the row and clears the selected account after confirming a revoked invitation', async () => {
    const { result, queryClient, onAccountRemoved } = renderActions();

    act(() => result.current.revoke(account));
    const action = openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>;
    expect(action).toMatchObject({
      title: 'Revoke Invitation',
      confirmVariant: 'danger',
    });

    await act(() => action.onConfirm());

    expect(revokeAccountInvite).toHaveBeenCalledWith(account.id);
    expect(readTable(queryClient, tableQueryKey)).toEqual({ rows: [], reloading: false });
    expect(onAccountRemoved).toHaveBeenCalledWith(account.id);
  });
});

/**
 * Mounts account actions with the account already loaded in an isolated table cache, and selected-account callbacks.
 * @example renderActions() // hook result and the cache it updates
 */
function renderActions() {
  const queryClient = createTestQueryClient();
  seedTableRows(queryClient, tableQueryKey, [account]);
  const onAccountSynced = vi.fn<NonNullable<AccountActionsOptions['onAccountSynced']>>();
  const onAccountRemoved = vi.fn<NonNullable<AccountActionsOptions['onAccountRemoved']>>();
  return {
    queryClient,
    onAccountSynced,
    onAccountRemoved,
    ...renderHook(() => useAccountActions({ accountTableQueryKey: tableQueryKey, onAccountSynced, onAccountRemoved }), {
      wrapper: createQueryClientWrapper(queryClient),
    }),
  };
}
