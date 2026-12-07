import type { ReactElement } from 'react';
import { getErrorMessage } from '../../../http/errors';
import PageHeader from '../../../common/components/PageHeader/PageHeader';
import PageMessageOverlay from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import useAccountData from './hooks/data/useAccountData';
import { USER_ROLE_LABELS, USER_ROLES, type UserRole } from '../Users/types';
import './Account.css';

/**
 * Displays the current account identity and assigned programs.
 * @example <Account />
 */
export default function Account(): ReactElement {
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
    <PageMessageOverlay messages={[programError]} />
  </main>;
}

/**
 * Narrows the signed-in role, which authentication supplies as an unvalidated string, to a known user role.
 * @param role - Role identifier from authentication, or `—` when absent.
 * @example isUserRole('project_manager') // true
 * @example isUserRole('—') // false
 */
function isUserRole(role: string): role is UserRole {
  return (USER_ROLES as readonly string[]).includes(role);
}
