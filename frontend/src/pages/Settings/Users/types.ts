export const STAFF_ROLES = ['staff', 'project_manager', 'admin'] as const;

export const USER_ROLES = ['admin', 'project_manager', 'staff', 'youth'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  project_manager: 'Project Manager',
  staff: 'Staff',
  youth: 'Youth',
};

export const USER_STATUSES = ['invited', 'active', 'inactive'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
export type EditableUserStatus = Exclude<UserStatus, 'invited'>;

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  programIds: string[];
}

export interface UserFilters {
  search: string;
  roles: UserRole[];
  statuses: UserStatus[];
}

export const USER_TABLE_KEYS = ['name', 'email', 'role', 'status', 'createdAt'] as const;
export type UserSortKey = (typeof USER_TABLE_KEYS)[number];

export type AccountModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; account: User };
