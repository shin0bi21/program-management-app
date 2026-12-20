import { expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser } from '../../../../../common/test/db.ts';
import { generateToken } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

it('requires authentication and the matching capability on task reads and writes', async () => {
  const user = await seedTestUser({ role: 'admin' });
  try {
    const readOnly = generateToken(user.userId, user.role, user.email, ['read:tasks']);
    const writeOnly = generateToken(user.userId, user.role, user.email, ['write:tasks']);
    const endpoint = `/api/tasks/${crypto.randomUUID()}/placement`;

    const unauthenticated = await app.inject({ method: 'GET', url: '/api/tasks' });
    const deniedRead = await app.inject({ method: 'GET', url: '/api/tasks', headers: { authorization: `Bearer ${writeOnly}` } });
    const deniedWrite = await app.inject({ method: 'PATCH', url: endpoint, headers: { authorization: `Bearer ${readOnly}` }, payload: { startDate: '2026-08-10', dueDate: '2026-08-10' } });

    expect(unauthenticated.statusCode).toBe(401);
    expect(deniedRead.statusCode).toBe(403);
    expect(deniedWrite.statusCode).toBe(403);

    for (const url of ['/api/tasks', '/api/tasks/list', '/api/tasks/calendar?start=2026-08-10&end=2026-08-10']) {
      const response = await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${readOnly}` } });
      expect(response.statusCode, url).toBe(200);
    }
  } finally {
    await deleteTestUser(user.userId);
  }
});
