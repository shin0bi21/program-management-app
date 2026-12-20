import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import YouthModal from '../../../../Youth/components/YouthModal/YouthModal';
import AccountModal from '../../components/AccountModal/AccountModal';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../../api/accounts.api';
import { setYouth } from '../../../../Youth/api/youth.api';
import type { SetAccountInput, SetAccountStatusInput, Account } from '../../../../../../../backend/src/features/settings/accounts/common/contracts/account.schemas';
import type { SetYouthInput } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

const YOUTH_QUERY_KEY = ['youth', 'table'] as const;

interface UseAccountActionsOptions {
  accountTableQueryKey: readonly unknown[];
}

/**
 * Owns account editor, youth-invitation, and confirmation workflows with cache reconciliation.
 * @param options - Table cache prefix updated after account mutations.
 * @example const actions = useAccountActions({ accountTableQueryKey })
 */
export default function useAccountActions({ accountTableQueryKey }: UseAccountActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  const saveAccount = useCallback(async (data: SetAccountInput, account?: Account) => {
    const savedAccount = account ? await setAccount(data, account.id) : await setAccount(data);

    // Identity and assignments affect both resource labels and authorized reference scope.
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('tasks') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('hours') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs('assigned') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.sessionScheduling });

    if (account) {
      replaceInfiniteListRow(queryClient, accountTableQueryKey, savedAccount);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
  }, [accountTableQueryKey, queryClient]);

  // Youth invitations affect both the account list and youth-profile data.
  const saveYouthInvitation = useCallback(async (input: SetYouthInput) => {
    await setYouth(input);
    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
    void queryClient.invalidateQueries({ queryKey: YOUTH_QUERY_KEY });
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
    },
  }), [accountTableQueryKey, openModal, queryClient]);

  const setStatus = useCallback((account: Account, status: SetAccountStatusInput['status']) => {
    const activating = status === 'active';
    openModal(ConfirmModal, {
      title: activating ? 'Activate Account' : 'Deactivate Account',
      message: `${activating ? 'Activate' : 'Deactivate'} login access for ${account.firstName} ${account.lastName}?`,
      confirmVariant: activating ? 'primary' : 'danger',
      successMessage: activating ? 'Account activated' : 'Account deactivated',
      onConfirm: async () => {
        const savedAccount = await setAccountStatus(account.id, status);
        replaceInfiniteListRow(queryClient, accountTableQueryKey, savedAccount);
        void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('tasks') });
        void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('hours') });
      },
    });
  }, [accountTableQueryKey, openModal, queryClient]);

  return {
    add,
    edit,
    inviteYouth,
    revoke,
    setStatus,
  };
}
