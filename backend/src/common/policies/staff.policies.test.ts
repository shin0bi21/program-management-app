import { afterAll, beforeAll, expect, it } from 'vitest';
import type { UserRole } from '../contracts/access.schemas.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import { deleteTestUser, seedTestUser, sql, type SeededUser } from '../test/db.ts';
import type { SessionUser } from '../types/auth.ts';
import { assertStaffChoice } from './staff.policies.ts';

let staff: SeededUser;
let coworker: SeededUser;
beforeAll(async () => {
  staff = await seedTestUser({ role: 'staff' });
  coworker = await seedTestUser({ role: 'staff' });
});
afterAll(async () => {
  await deleteTestUser(staff.userId);
  await deleteTestUser(coworker.userId);
});

it('limits staff to choosing themselves while administrators choose anyone', async () => {
  await expect(assertStaffChoice(signedInAs('staff'), staff.userId, undefined, sql)).resolves.toBeUndefined();
  await expect(assertStaffChoice(signedInAs('staff'), coworker.userId, undefined, sql)).rejects.toBeInstanceOf(ForbiddenError);
  await expect(assertStaffChoice(signedInAs('staff'), coworker.userId, staff.userId, sql)).rejects.toBeInstanceOf(ForbiddenError);
  await expect(assertStaffChoice(signedInAs('admin'), coworker.userId, undefined, sql)).resolves.toBeUndefined();
});

it('keeps a saved staff member but rejects newly choosing an inactive account', async () => {
  const admin = signedInAs('admin');
  await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${coworker.userId}`;

  await expect(assertStaffChoice(admin, coworker.userId, coworker.userId, sql)).resolves.toBeUndefined();
  await expect(assertStaffChoice(admin, coworker.userId, undefined, sql)).rejects.toBeInstanceOf(NotFoundError);
});

/**
 * Signs the seeded staff member in under a role.
 * @example signedInAs('admin') // the same account with administrator access
 */
function signedInAs(role: UserRole): SessionUser {
  return { userId: staff.userId, role };
}
