import { getErrorMessage } from '../../../http/errors';
import PageHeader from '../../../common/components/PageHeader/PageHeader';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import useAccountData from './hooks/data/useAccountData';
import { accountRoleSchema, type AccountRole } from '../../../../../backend/src/features/settings/accounts/contracts/account.schemas';
import { USER_ROLE_LABELS } from '../Users/types';
import './Account.css';

/**
 * Displays the current account identity and assigned programs.
 * @example <Account />
 */
export default function Account() {
  // Page data.
  const { name, email, role, programData } = useAccountData();
  const programNames = (programData.data ?? []).map(program => program.title).join(', ');

  // Page messages.
  const programError = programData.error ? {
    message: getErrorMessage(programData.error, 'Could not load programs'),
    action: { label: 'Retry', onClick: () => { void programData.refetch(); } },
  } : null;

  // Page body.
  const body = (
    <div className="account-card">
      <div className="account-field">
        <span className="account-label">Name</span>
        <span className="account-value">{name}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Email</span>
        <span className="account-value">{email}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Role</span>
        <span className="account-value account-role">{isUserRole(role) ? USER_ROLE_LABELS[role] : role}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Programs</span>
        <span className="account-value">
          {programData.isLoading ? 'Loading…' : programNames || '—'}
        </span>
      </div>
    </div>
  );

  return <main className="page-container">
    <PageHeader title="My Account" />
    {body}
    <MessageOverlay dismissLabel="Dismiss page messages" messages={[programError]} />
  </main>;
}

/**
 * Narrows the signed-in role, which authentication supplies as an unvalidated string, to a known user role.
 * @param role - Role identifier from authentication, or `—` when absent.
 * @example isUserRole('project_manager') // true
 * @example isUserRole('—') // false
 */
function isUserRole(role: string): role is AccountRole {
  return accountRoleSchema.safeParse(role).success;
}
