import type { AccountRole } from '../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

export const USER_ROLE_LABELS: Record<AccountRole, string> = {
  admin: 'Admin',
  project_manager: 'Project Manager',
  staff: 'Staff',
  youth: 'Youth',
};
