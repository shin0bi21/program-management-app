import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import UserTable from './components/UserTable/UserTable';
import useUserPreferences from './hooks/preferences/useUserPreferences';
import useAccountSelection from './hooks/selection/useAccountSelection';

const ACCOUNTS_QUERY_KEY = ['accounts'] as const;

/**
 * Composes account preferences and selection with the accounts table.
 * @example <Users /> // account records and invitation workflows
 */
export default function Users() {
  // Permissions and services.
  const { role, permissions } = useAuth();
  const isAdmin = role === 'admin';
  const canWrite = permissions.includes('write:accounts');
  const canInviteYouth = permissions.includes('write:youth_profiles');

  // Page data and preferences.
  const preferences = useUserPreferences(isAdmin);

  // Selection.
  const selection = useAccountSelection();

  // Page messages.
  const pageMessages = [preferences.error];

  // Page body.
  const body = (
    <UserTable
      queryKey={ACCOUNTS_QUERY_KEY}
      filters={preferences.appliedFilters}
      canWrite={canWrite}
      isAdmin={isAdmin}
      canInviteYouth={canInviteYouth}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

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
    />
  </>;
}
