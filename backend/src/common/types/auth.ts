import type { HomepagePermission } from '../../features/homepage/common/policies/homepage.policies.ts';
import type { OutreachPermission } from '../../features/outreach/leads/common/policies/lead.policies.ts';
import type { ProgramPermission } from '../../features/programming/programs/common/policies/program.policies.ts';
import type { SessionPermission } from '../../features/programming/sessions/common/policies/session.policies.ts';
import type { AuditPermission } from '../policies/audit.policies.ts';
import type { StaffPermission } from '../policies/staff.policies.ts';
import type { AccountPermission } from '../../features/admin/accounts/common/policies/account.policies.ts';
import type { SettingsPermission } from '../../features/settings/preferences/common/policies/preferences.policies.ts';
import type { HoursPermission } from '../../features/staff/hours/common/policies/hours.policies.ts';
import type { TaskPermission } from '../../features/staff/tasks/common/policies/task.policies.ts';
import type { YouthPermission } from '../../features/youth/common/policies/youth.policies.ts';

export type UserRole = string;

export type Permission =
  | AccountPermission
  | AuditPermission
  | HomepagePermission
  | HoursPermission
  | OutreachPermission
  | ProgramPermission
  | SessionPermission
  | SettingsPermission
  | StaffPermission
  | TaskPermission
  | YouthPermission;

/** The signed-in user attached to each authenticated request, read fresh from their session. */
export interface SessionUser {
  userId: string;
  email: string;
  role: UserRole;
  permissions: Permission[];
}
