import type { AccountRole } from '../../../../../backend/src/features/settings/accounts/common/contracts/account.schemas';

export const USER_ROLE_LABELS: Record<AccountRole, string> = {
  admin: 'Admin',
  project_manager: 'Project Manager',
  staff: 'Staff',
  youth: 'Youth',
};
