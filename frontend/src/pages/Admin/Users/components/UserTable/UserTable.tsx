import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../../common/components/Table/Table';
import type { Account, AccountFilters, SetAccountStatusInput } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { AccountSortKey } from '../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';
import YouthModal from '../../../../Youth/Profiles/components/YouthModal/YouthModal';
import AccountModal from '../AccountModal/AccountModal';
import useUserTable from './hooks/useUserTable';
import useUserTableData from './hooks/useUserTableData';
import { revokeAccountInvite, setAccountStatus } from '../../api/accounts.api';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useRecordSelection from '../../../../../common/components/PageContainer/hooks/useRecordSelection';

interface UserTableProps {
  queryKey: readonly unknown[];
  filters: AccountFilters;
  isAdmin: boolean;
  selection: ReturnType<typeof useRecordSelection<Account>>;
  preferences: ReturnType<typeof useTablePreferences<AccountSortKey>>;
  ready?: boolean;
}

/**
 * Displays filtered account rows and saves the invitations and changes made from them.
 * @param props.queryKey - Page namespace for account queries; the table's rows load under its 'table' key.
 * @example <UserTable queryKey={['accounts']} filters={filters} isAdmin preferences={tablePreferences} selection={selection} />
 */
export default function UserTable({
  queryKey,
  filters,
  isAdmin,
  preferences,
  selection,
  ready = true,
}: UserTableProps) {
  const { selectedRecord, selectRecord, updateSelectedRecord, removeSelectedRecord } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  // Rows.
  const query = useUserTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search || filters.roles.length || filters.statuses.length);

  // Cache synchronization.
  const syncAccount = useCallback((account: Account) => {
    updateSelectedRecord(account);
    replaceInfiniteListRow(queryClient, [...queryKey, 'table'], account);
  }, [queryClient, queryKey, updateSelectedRecord]);

  const reloadTable = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] });
  }, [queryClient, queryKey]);

  // Invite and edit workflows.
  const add = useCallback(() => openModal(AccountModal, { onSaved: reloadTable }), [openModal, reloadTable]);

  const inviteYouth = useCallback(() => openModal(YouthModal, {
    inviteYouth: true, onSaved: reloadTable,
  }), [openModal, reloadTable]);

  const edit = useCallback((account: Account) => openModal(AccountModal, {
    account, onSaved: syncAccount,
  }), [openModal, syncAccount]);

  // Status changes.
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

  // Revoke workflow (confirmation and removal).
  const revoke = useCallback((account: Account) => openModal(ConfirmModal, {
    title: 'Revoke Invitation',
    message: `Revoke the invitation for ${account.firstName} ${account.lastName}?`,
    confirmVariant: 'danger',
    successMessage: 'Invitation revoked',
    onConfirm: async () => {
      await revokeAccountInvite(account.id);
      removeInfiniteListRow(queryClient, [...queryKey, 'table'], account.id);
      removeSelectedRecord(account.id);
    },
  }), [openModal, queryClient, queryKey, removeSelectedRecord]);

  const columns = useUserTable({ isAdmin, actions: { edit, revoke, setStatus } });

  // Invitation actions.
  const addAction = isAdmin
    ? <ActionsMenu
      triggerLabel="+ Add"
      items={[
        { id: 'invite-staff', label: 'Invite Staff', onClick: add },
        { id: 'invite-youth', label: 'Invite Youth', onClick: inviteYouth },
      ]}
    />
    : <Button onClick={inviteYouth}>+ Add</Button>;

  return <Table
    label="Accounts"
    columns={columns}
    actions={addAction}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedRecord?.id}
    onRowSelect={selectRecord}
    state={preferences}
  />;
}
