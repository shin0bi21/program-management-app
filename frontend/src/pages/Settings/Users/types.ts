import type { AccountRole, AccountStatus } from '../../../../../backend/src/contracts/settings/accounts/account.schemas';

export const USER_ROLE_LABELS: Record<AccountRole, string> = {
  admin: 'Admin',
  project_manager: 'Project Manager',
  staff: 'Staff',
  youth: 'Youth',
};

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  createdAt: string;
  programIds: string[];
}

export interface UserFilters {
  search: string;
  roles: AccountRole[];
  statuses: AccountStatus[];
}

export const USER_TABLE_KEYS = ['name', 'email', 'role', 'status', 'createdAt'] as const;
export type UserSortKey = (typeof USER_TABLE_KEYS)[number];
