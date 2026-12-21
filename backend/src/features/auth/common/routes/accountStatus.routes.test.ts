import { describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateExpiredToken } from '../../../../common/test/fixtures/authFixtures.ts';
import { generateAccessToken } from '../../../../common/test/fixtures/authSessionFixtures.ts';

const app = buildApp();

describe('Protected request credentials', () => {
  it.each([
    ['active', 200],
    ['inactive', 403],
    ['invited', 403],
    ['missing', 403],
  ] as const)('checks current %s credentials for an already issued token', async (status, expectedStatus) => {
    const user = await seedTestUser({ role: 'staff' });

    try {
      const token = generateAccessToken(user.userId, user.email, 'staff');

      if (status === 'missing') {
        await sql`DELETE FROM user_credentials WHERE user_id = ${user.userId}`;
      } else {
        await sql`UPDATE user_credentials SET status = ${status} WHERE user_id = ${user.userId}`;
      }

      const response = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${token}` } });

      expect(response.statusCode).toBe(expectedStatus);
      if (expectedStatus === 403) {
        expect(response.json().error).toBe('Account is inactive');
      }
    } finally {
      await deleteTestUser(user.userId);
    }
  });

  it('rejects an expired access token', async () => {
    const user = await seedTestUser({ role: 'staff' });

    try {
      const token = generateExpiredToken(user.userId, 'staff');

      const response = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${token}` } });

      expect(response.statusCode).toBe(401);
      expect(response.json().error).toMatch(/expired/i);
    } finally {
      await deleteTestUser(user.userId);
    }
  });
});
