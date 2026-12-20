import type { ReactNode } from 'react';
import { useAuth } from '../../../auth/authContext';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ActionsMenu from '../../../common/components/ActionsMenu/ActionsMenu';
import { accountSortKeySchema } from '../../../../../backend/src/features/settings/accounts/common/contracts/account.schemas';
import UserTable from './components/UserTable/UserTable';
import useUserTable from './components/UserTable/hooks/useUserTable';
import useAccountActions from './hooks/actions/useAccountActions';
import useUserPreferences from './hooks/preferences/useUserPreferences';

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
  const tablePreferences = useTablePreferences({
    key: 'account-filters',
    tableKeys: accountSortKeySchema.options,
    defaultSorting: { key: 'name', direction: 'asc' },
  });

  // Page-spanning account actions, dialogs, and cache reconciliation.
  const actions = useAccountActions({
    accountTableQueryKey: ACCOUNTS_TABLE_QUERY_KEY,
  });

  // Table configuration.
  const columns = useUserTable({ canWrite, isAdmin, actions });

  // Page messages.
  const pageMessages = [preferences.error];

  // Page body.
  const body = (
    <UserTable
      queryKey={ACCOUNTS_TABLE_QUERY_KEY}
      filters={preferences.appliedFilters}
      columns={columns}
      preferences={tablePreferences}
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

  return <PageContainer
      title="Users"
      ariaLabel="Account records"
      loadingLabel="Loading saved account preferences…"
      messages={pageMessages}
      preferences={preferences}
      search={{
        label: 'Search accounts',
        placeholder: 'Search by name or email',
      }}
      columns={columns}
      tablePreferences={tablePreferences}
      table={body}
      actions={addAction}
  />;
}
