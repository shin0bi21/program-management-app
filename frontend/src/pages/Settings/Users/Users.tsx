import { useState, type ReactElement, type ReactNode } from 'react';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ActionsMenu from '../../../common/components/ActionsMenu/ActionsMenu';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { type PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import SchoolModal from '../../../common/features/SchoolModal/SchoolModal';
import useSchoolModal from '../../../common/features/SchoolModal/hooks/useSchoolModal';
import YouthModal from '../../Youth/components/YouthModal/YouthModal';
import { USER_TABLE_KEYS } from './types';
import AccountModal from './components/AccountModal/AccountModal';
import UserTable from './components/UserTable/UserTable';
import useUserTable from './components/UserTable/hooks/useUserTable';
import useAccountActions from './hooks/actions/useAccountActions';
import { useUserPreferences } from './hooks/preferences/useUserPreferences';
import useAccountModals from './hooks/useAccountModals';
import './Users.css';

const ACCOUNTS_TABLE_QUERY_KEY = ['accounts', 'table'] as const;

/**
 * Composes account preferences, permitted invitation actions, and mounted editors.
 * @example <Users /> // account records and invitation workflows
 */
export default function Users(): ReactElement {
  // Page-local errors.
  const [viewError, setViewError] = useState<PageMessageValue>(null);

  // Permissions and services.
  const { role, permissions } = useAuth();
  const isAdmin = role === 'admin';
  const canWrite = permissions.includes('write:accounts');
  const canInviteYouth = permissions.includes('write:youth_profiles');

  // Page data and preferences.
  const preferences = useUserPreferences(isAdmin, USER_TABLE_KEYS);

  // Page-spanning account actions and cache reconciliation.
  const { revokeInvite, toggleStatus, syncSavedAccount, syncYouthInvitation } = useAccountActions({
    accountTableQueryKey: ACCOUNTS_TABLE_QUERY_KEY,
  });

  // Account, youth-invitation, and confirmation modal workflows.
  const modals = useAccountModals({ revokeInvite, toggleStatus });
  const schoolModal = useSchoolModal();
  const closeYouthInvite = () => {
    schoolModal.close();
    modals.youthInvite.close();
  };

  // Table configuration.
  const { columns } = useUserTable({
    canWrite,
    isAdmin,
    onEdit: modals.account.open,
    onRevoke: modals.confirmation.requestRevoke,
    onToggleStatus: modals.confirmation.requestStatusToggle,
  });

  const canManageStaff = isAdmin && canWrite;
  const isAccountModalOpen = canManageStaff && modals.account.target !== null;
  const accountTarget = modals.account.target;
  const editedAccount = accountTarget && accountTarget !== 'new' ? accountTarget : undefined;

  // Page messages.
  const pageMessages = [preferences.error, viewError];

  // Page body.
  const body = (
    <UserTable
      queryKey={ACCOUNTS_TABLE_QUERY_KEY}
      filters={preferences.appliedFilters}
      columns={columns}
      preferences={preferences.table}
      onMessageChange={setViewError}
    />
  );

  // Actions and dialogs.
  const accountModal = (
    <AccountModal
      isOpen={isAccountModalOpen}
      account={editedAccount}
      onClose={modals.account.close}
      onSuccess={savedAccount => syncSavedAccount(savedAccount, accountTarget === 'new')}
    />
  );

  const youthInviteModal = (
    <YouthModal
      isOpen={modals.youthInvite.open}
      inviteYouth
      suspended={schoolModal.action !== null}
      onManageSchool={schoolModal.open}
      onClose={closeYouthInvite}
      onSuccess={syncYouthInvitation}
    />
  );

  const schoolDialog = (
    <SchoolModal workflow={schoolModal} />
  );

  const confirmationModal = (
    <ConfirmModal
      action={modals.confirmation.action}
      onClose={modals.confirmation.close}
    />
  );

  let addAction: ReactNode = null;
  if (canManageStaff && canInviteYouth) {
    addAction = <ActionsMenu
      triggerLabel="+ Add"
      items={[
        { id: 'invite-staff', label: 'Invite Staff', onClick: modals.account.openNew },
        { id: 'invite-youth', label: 'Invite Youth', onClick: modals.youthInvite.show },
      ]}
    />;
  } else if (canInviteYouth) {
    addAction = <Button onClick={modals.youthInvite.show}>+ Add</Button>;
  } else if (canManageStaff) {
    addAction = <Button onClick={modals.account.openNew}>+ Add</Button>;
  }
  const pageActions = <div className="users-actions">{addAction}</div>;

  return <>
    <PageContainer
      title="Users"
      className="manage-accounts-page"
      ariaLabel="Account records"
      loadingLabel="Loading saved account preferences…"
      messages={pageMessages}
      preferences={preferences}
      search={{
        label: 'Search accounts',
        placeholder: 'Search by name or email',
      }}
      columns={columns}
      table={body}
      actions={pageActions}
    />
    {accountModal}
    {youthInviteModal}
    {schoolDialog}
    {confirmationModal}
  </>;
}
