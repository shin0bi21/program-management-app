import { getErrorMessage } from '../../../http/errors';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import useAccountData from './hooks/data/useAccountData';
import { accountRoleSchema, type AccountRole } from '../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { USER_ROLE_LABELS } from '../../Admin/Users/types';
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

  return <PageContainer title="My Account" ariaLabel="My Account" messages={[programError]}>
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
  </PageContainer>;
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
