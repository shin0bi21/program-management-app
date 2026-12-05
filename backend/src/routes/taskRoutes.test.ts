import { expect, it } from 'vitest';
import crypto from 'crypto';
import request from 'supertest';
import { createApp } from '../../tests/shared/app';
import { deleteTestUser, seedTestUser } from '../../tests/shared/db';
import { generateToken } from '../../tests/shared/tokenHelpers';

const app = createApp();

it('requires authentication and the matching capability on task reads and writes', async () => {
  const user = await seedTestUser({ role: 'admin' });
  try {
    const readOnly = generateToken(user.userId, user.role, user.email, ['read:tasks']);
    const writeOnly = generateToken(user.userId, user.role, user.email, ['write:tasks']);
    const endpoint = `/api/tasks/${crypto.randomUUID()}/placement`;

    const unauthenticated = await request(app).get('/api/tasks');
    const deniedRead = await request(app).get('/api/tasks').set('Authorization', `Bearer ${writeOnly}`);
    const deniedWrite = await request(app).patch(endpoint).set('Authorization', `Bearer ${readOnly}`)
      .send({ startDate: '2026-08-10', dueDate: '2026-08-10' });

    expect(unauthenticated.status).toBe(401);
    expect(deniedRead.status).toBe(403);
    expect(deniedWrite.status).toBe(403);
  } finally {
    await deleteTestUser(user.userId);
  }
});
