import { describe, expect, it } from 'vitest';
import { sql } from '../../../../../common/db/client.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { accountRoleScope, assertAccountRoleChoice } from './account.policies.ts';

describe('Account policies', () => {
  const admin: SessionUser = { userId: crypto.randomUUID(), role: 'admin' };
  const staff: SessionUser = { ...admin, role: 'staff' };

  it('shows staff only youth accounts and administrators every account', async () => {
    const visibleRoles = async (user: SessionUser) => {
      const rows = await sql<{ role: string }[]>`
        SELECT account.role
        FROM (VALUES ('admin'), ('staff'), ('youth')) AS account(role)
        WHERE ${accountRoleScope(user, sql`account.role`)}
        ORDER BY account.role
      `;
      return rows.map(row => row.role);
    };

    expect(await visibleRoles(staff)).toEqual(['youth']);
    expect(await visibleRoles(admin)).toEqual(['admin', 'staff', 'youth']);
  });

  it('lets staff save only youth accounts and administrators save any role', () => {
    expect(() => assertAccountRoleChoice(staff, 'youth')).not.toThrow();
    expect(() => assertAccountRoleChoice(staff, 'staff')).toThrow('Staff can only manage youth accounts');
    expect(() => assertAccountRoleChoice(staff, 'admin')).toThrow('Staff can only manage youth accounts');
    expect(() => assertAccountRoleChoice(admin, 'admin')).not.toThrow();
  });
});
