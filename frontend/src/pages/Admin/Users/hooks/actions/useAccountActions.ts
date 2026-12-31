import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import YouthModal from '../../../../Youth/components/YouthModal/YouthModal';
import AccountModal from '../../components/AccountModal/AccountModal';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../../api/accounts.api';
import { setYouth } from '../../../../Youth/api/youth.api';
import type { SetAccountInput, SetAccountStatusInput, Account } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { SetYouthInput } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

interface UseAccountActionsOptions {
  accountTableQueryKey: readonly unknown[];
  onAccountRemoved?: (accountId: Account['id']) => void;
  onAccountSynced?: (account: Account) => void;
}

/**
 * Owns account editor, youth-invitation, and confirmation workflows with cache reconciliation.
 * @param options - Table cache prefix and selected-account callbacks updated after account mutations.
 * @example const actions = useAccountActions({ accountTableQueryKey })
 */
export default function useAccountActions({
  accountTableQueryKey,
  onAccountRemoved,
  onAccountSynced,
}: UseAccountActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  const syncAccount = useCallback((account: Account) => {
    onAccountSynced?.(account);
    replaceInfiniteListRow(queryClient, accountTableQueryKey, account);
  }, [accountTableQueryKey, onAccountSynced, queryClient]);

  const saveAccount = useCallback(async (data: SetAccountInput, account?: Account) => {
    const savedAccount = account ? await setAccount(data, account.id) : await setAccount(data);

    if (account) {
      syncAccount(savedAccount);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
  }, [accountTableQueryKey, queryClient, syncAccount]);

  const saveYouthInvitation = useCallback(async (input: SetYouthInput) => {
    await setYouth(input);
    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
  }, [accountTableQueryKey, queryClient]);

  const add = useCallback(() => openModal(AccountModal, { onSave: saveAccount }), [openModal, saveAccount]);
  const edit = useCallback((account: Account) => openModal(AccountModal, {
    account, onSave: data => saveAccount(data, account),
  }), [openModal, saveAccount]);
  const inviteYouth = useCallback(() => openModal(YouthModal, {
    inviteYouth: true, onSave: saveYouthInvitation,
  }), [openModal, saveYouthInvitation]);

  const revoke = useCallback((account: Account) => openModal(ConfirmModal, {
    title: 'Revoke Invitation',
    message: `Revoke the invitation for ${account.firstName} ${account.lastName}?`,
    confirmVariant: 'danger',
    successMessage: 'Invitation revoked',
    onConfirm: async () => {
      await revokeAccountInvite(account.id);
      removeInfiniteListRow(queryClient, accountTableQueryKey, account.id);
      onAccountRemoved?.(account.id);
    },
  }), [accountTableQueryKey, onAccountRemoved, openModal, queryClient]);

  const setStatus = useCallback((account: Account, status: SetAccountStatusInput['status']) => {
    const activating = status === 'active';
    openModal(ConfirmModal, {
      title: activating ? 'Activate Account' : 'Deactivate Account',
      message: `${activating ? 'Activate' : 'Deactivate'} login access for ${account.firstName} ${account.lastName}?`,
      confirmVariant: activating ? 'primary' : 'danger',
      successMessage: activating ? 'Account activated' : 'Account deactivated',
      onConfirm: async () => {
        syncAccount(await setAccountStatus(account.id, status));
      },
    });
  }, [openModal, syncAccount]);

  return {
    add,
    edit,
    inviteYouth,
    revoke,
    setStatus,
  };
}
