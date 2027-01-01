import { z } from 'zod';

/** Every role an account can have. */
export const userRoleSchema = z.enum(['admin', 'staff', 'youth']);

/** The roles that can use each part of the app. API routes and frontend pages both name one of these. */
const ACCESS = {
  staff: ['admin', 'staff'],
  admin: ['admin'],
} satisfies Record<string, UserRole[]>;

export type UserRole = z.infer<typeof userRoleSchema>;
export type Access = keyof typeof ACCESS;

/**
 * Checks whether a role can use a part of the app; signed-out visitors, whose role is null, can't.
 * @example hasAccess('staff', 'admin') // false
 */
export function hasAccess(role: UserRole | null, access: Access): boolean {
  return ACCESS[access].some(allowed => allowed === role);
}
