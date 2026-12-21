import { describe, expect, it, vi } from 'vitest';
import * as revocation from '../services/tokenRevocation.service.ts';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser } from '../../../../common/test/db.ts';
import { generateAccessToken } from '../../../../common/test/fixtures/authSessionFixtures.ts';

const app = buildApp();

describe('Logout failure propagation', () => {
  it.each([
    ['database availability', Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }), 503],
    ['unexpected persistence', new Error('Revocation persistence failed'), 500],
  ])('reports %s failure while clearing the browser cookie', async (_label, failure, status) => {
    const user = await seedTestUser({ role: 'staff' });
    const token = generateAccessToken(user.userId, user.email, 'staff');
    const revoke = vi.spyOn(revocation, 'revokeAccessToken').mockRejectedValueOnce(failure);

    try {
      const response = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: `Bearer ${token}`, 'x-request-id': 'logout-failure' } });

      expect(response.statusCode).toBe(status);
      expect(response.json()).toMatchObject({ error: expect.any(String), requestId: 'logout-failure' });
      expect(response.json().message).toBeUndefined();
      expect(response.cookies).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'refreshToken', value: '' }),
      ]));
    } finally {
      revoke.mockRestore();
      await deleteTestUser(user.userId);
    }
  });

  it('still succeeds for invalid tokens without attempting revocation', async () => {
    const revoke = vi.spyOn(revocation, 'revokeAccessToken');
    try {
      const response = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: 'Bearer invalid-token', cookie: 'refreshToken=invalid-token' } });

      expect(response.statusCode).toBe(200);
      expect(revoke).not.toHaveBeenCalled();
    } finally {
      revoke.mockRestore();
    }
  });
});
