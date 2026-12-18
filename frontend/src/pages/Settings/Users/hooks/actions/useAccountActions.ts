import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { revokeAccountInvite, setAccount, setAccountStatus } from '../../api/accounts.api';
import { setYouth } from '../../../../Youth/api/youth.api';
import type { SetAccountInput, SetAccountStatusInput, Account } from '../../../../../../../backend/src/features/settings/accounts/contracts/account.schemas';
import type { SetYouthInput } from '../../../../../../../backend/src/features/youth/contracts/youth.schemas';

const YOUTH_QUERY_KEY = ['youth', 'table'] as const;

type AccountModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; account: Account };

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
  const [accountTarget, setAccountTarget] = useState<AccountModalTarget | null>(null);
  const [youthInviteOpen, setYouthInviteOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);

  const add = useCallback(() => setAccountTarget({ mode: 'add' }), []);
  const edit = useCallback((account: Account) => setAccountTarget({ mode: 'edit', account }), []);
  const closeAccountModal = useCallback(() => setAccountTarget(null), []);
  const inviteYouth = useCallback(() => setYouthInviteOpen(true), []);
  const closeYouthInvite = useCallback(() => setYouthInviteOpen(false), []);
  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  const saveAccount = useCallback(async (data: SetAccountInput) => {
    const isEdit = accountTarget?.mode === 'edit';
    const savedAccount = isEdit
      ? await setAccount(data, accountTarget.account.id)
      : await setAccount(data);

    // Identity and assignments affect both resource labels and authorized reference scope.
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('tasks') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.staff('hours') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs('assigned') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.sessionScheduling });

    if (isEdit) {
      replaceInfiniteListRow(queryClient, accountTableQueryKey, savedAccount);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
  }, [accountTableQueryKey, accountTarget, queryClient]);

  // Youth invitations affect both the account list and youth-profile data.
  const saveYouthInvitation = useCallback(async (input: SetYouthInput) => {
    await setYouth(input);
    void queryClient.invalidateQueries({ queryKey: accountTableQueryKey });
    void queryClient.invalidateQueries({ queryKey: YOUTH_QUERY_KEY });
  }, [accountTableQueryKey, queryClient]);

  const revoke = useCallback((account: Account) => setConfirmation({
    title: 'Revoke Invitation',
    message: `Revoke the invitation for ${account.firstName} ${account.lastName}?`,
    confirmVariant: 'danger',
    successMessage: 'Invitation revoked',
    onConfirm: async () => {
      await revokeAccountInvite(account.id);
      removeInfiniteListRow(queryClient, accountTableQueryKey, account.id);
    },
  }), [accountTableQueryKey, queryClient]);

  const setStatus = useCallback((account: Account, status: SetAccountStatusInput['status']) => {
    const activating = status === 'active';
    setConfirmation({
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
  }, [accountTableQueryKey, queryClient]);

  return {
    add,
    edit,
    inviteYouth,
    revoke,
    setStatus,
    accountModal: { target: accountTarget, close: closeAccountModal, save: saveAccount },
    youthInviteModal: { open: youthInviteOpen, close: closeYouthInvite, save: saveYouthInvitation },
    confirmation: { action: confirmation, close: closeConfirmation },
  };
}
