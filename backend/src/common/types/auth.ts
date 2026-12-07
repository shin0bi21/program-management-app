import type { HomepagePermission } from '../../features/homepage/homepage.permissions';
import type { OutreachPermission } from '../../features/outreach/leads/lead.permissions';
import type { ProgramPermission } from '../../features/programming/programs/program.permissions';
import type { SessionPermission } from '../../features/programming/sessions/session.permissions';
import type { AccountPermission } from '../../features/settings/accounts/account.permissions';
import type { SettingsPermission } from '../../features/settings/preferences/preference.permissions';
import type { HoursPermission } from '../../features/staff/hours/hours.permissions';
import type { TaskPermission } from '../../features/staff/tasks/task.permissions';
import type { YouthPermission } from '../../features/youth/youth.permissions';

export type UserRole = string;

export type Permission =
  | AccountPermission
  | HomepagePermission
  | HoursPermission
  | OutreachPermission
  | ProgramPermission
  | SessionPermission
  | SettingsPermission
  | TaskPermission
  | YouthPermission;

export interface BaseTokenPayload {
  userId: string;
  email: string;
  jti: string;
  iat?: number;
  exp?: number;
}

export interface AccessTokenPayload extends BaseTokenPayload {
  role: UserRole;
  permissions: Permission[];
  tokenType: 'access';
  iat: number;
  exp: number;
}

export interface RefreshTokenPayload extends BaseTokenPayload {
  tokenType: 'refresh';
  iat: number;
  exp: number;
}
