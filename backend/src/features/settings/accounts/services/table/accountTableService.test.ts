import { randomUUID } from 'crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql, type SeedOverrides } from '../../../../../common/test/db.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { AccountQuery } from '../../../../../contracts/settings/accounts/account.schemas.ts';
import { getAccountTableData } from './accountTableService.ts';

const admin: AccessTokenPayload = {
  userId: randomUUID(),
  email: 'account-table-admin@test.local',
  role: 'admin',
  permissions: ['read:accounts'],
  tokenType: 'access',
  iat: 0,
  exp: 0,
  jti: 'account-table-test',
};

const baseQuery: AccountQuery = {
  search: '',
  roles: [],
  statuses: [],
  sort: 'name',
  direction: 'asc',
};

const seededIds: string[] = [];

describe('getAccountTableData', () => {
  afterEach(async () => {
    for (const id of seededIds.splice(0)) await deleteTestUser(id);
  });

  it('matches any selected role', async () => {
    const tag = `account-roles-${randomUUID()}`;
    const adminAccount = await seedAccount({ email: `${tag}-admin@test.local`, role: 'admin' });
    const staffAccount = await seedAccount({ email: `${tag}-staff@test.local`, role: 'staff' });
    await seedAccount({ email: `${tag}-youth@test.local`, role: 'youth' });

    const { rows } = await getAccountTableData(admin, { ...baseQuery, roles: ['admin', 'staff'], search: tag });

    expect(rows.map(account => account.id).sort()).toEqual([adminAccount.userId, staffAccount.userId].sort());
  });

  it('filters by status without a role selection', async () => {
    const tag = `account-status-${randomUUID()}`;
    const inactive = await seedAccount({ email: `${tag}-inactive@test.local`, role: 'staff' });
    await seedAccount({ email: `${tag}-active@test.local`, role: 'staff' });
    await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${inactive.userId}`;

    const { rows } = await getAccountTableData(admin, { ...baseQuery, statuses: ['inactive'], search: tag });

    expect(rows).toEqual([expect.objectContaining({ id: inactive.userId, status: 'inactive' })]);
  });

  it('searches partial names case-insensitively', async () => {
    const suffix = Date.now().toString().slice(-6);
    const named = await seedAccount({
      email: `partial-name-${suffix}@test.local`,
      firstName: `Quartz${suffix}`,
      lastName: 'Searchable',
      role: 'staff',
    });

    const { rows } = await getAccountTableData(admin, { ...baseQuery, search: `quartz${suffix.slice(0, 3)}` });

    expect(rows.map(account => account.id)).toEqual([named.userId]);
  });
});

/**
 * Seeds an account that is removed after the current test.
 * @param overrides - Fields for the seeded account, such as its email and role.
 * @example await seedAccount({ email: 'tag-staff@test.local', role: 'staff' })
 */
async function seedAccount(overrides: SeedOverrides) {
  const account = await seedTestUser(overrides);
  seededIds.push(account.userId);
  return account;
}
