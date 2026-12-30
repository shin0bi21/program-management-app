import type { ReactNode } from 'react';
import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import Button from '../../../common/components/Button/Button';
import ActionsMenu from '../../../common/components/ActionsMenu/ActionsMenu';
import UserTable from './components/UserTable/UserTable';
import useAccountActions from './hooks/actions/useAccountActions';
import useUserPreferences from './hooks/preferences/useUserPreferences';
import useAccountSelection from './hooks/selection/useAccountSelection';

const ACCOUNTS_TABLE_QUERY_KEY = ['accounts', 'table'] as const;

/**
 * Composes account preferences, permitted invitation actions, and mounted editors.
 * @example <Users /> // account records and invitation workflows
 */
export default function Users() {
  // Permissions and services.
  const { role, permissions } = useAuth();
  const isAdmin = role === 'admin';
  const canWrite = permissions.includes('write:accounts');
  const canInviteYouth = permissions.includes('write:youth_profiles');
  const canManageStaff = isAdmin && canWrite;

  // Page data and preferences.
  const preferences = useUserPreferences(isAdmin);

  // Selection and actions.
  const selection = useAccountSelection();
  const actions = useAccountActions({
    accountTableQueryKey: ACCOUNTS_TABLE_QUERY_KEY,
    onAccountRemoved: selection.removeSelectedAccount,
    onAccountSynced: selection.updateSelectedAccount,
  });

  // Page messages.
  const pageMessages = [preferences.error];

  // Page body.
  const body = (
    <UserTable
      queryKey={ACCOUNTS_TABLE_QUERY_KEY}
      filters={preferences.appliedFilters}
      canWrite={canWrite}
      isAdmin={isAdmin}
      actions={actions}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  // Invitation actions.
  let addAction: ReactNode = null;
  if (canManageStaff && canInviteYouth) {
    addAction = <ActionsMenu
      triggerLabel="+ Add"
      items={[
        { id: 'invite-staff', label: 'Invite Staff', onClick: actions.add },
        { id: 'invite-youth', label: 'Invite Youth', onClick: actions.inviteYouth },
      ]}
    />;
  } else if (canInviteYouth) {
    addAction = <Button onClick={actions.inviteYouth}>+ Add</Button>;
  } else if (canManageStaff) {
    addAction = <Button onClick={actions.add}>+ Add</Button>;
  }

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Users"
      ariaLabel="Account records"
      preferences={preferences}
      search={{
        label: 'Search accounts',
        placeholder: 'Search by name or email',
      }}
      table={body}
      actions={addAction}
    />
  </>;
}
