import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser } from '../../../../common/test/db.ts';
import { createTestSession, deleteTestYouth } from '../../../../common/test/fixtures/youthFixtures.ts';

const app = buildApp();

describe('GET /api/youth/:id/audit', () => {
  let adminUserId: string;
  let adminToken: string;
  let youthId: string;

  beforeAll(async () => {
    adminUserId = (await seedTestUser()).userId;
    adminToken = await createTestSession(adminUserId);
    const created = await app.inject({
      method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { firstName: 'Audit', lastName: 'Before' },
    });
    expect(created.statusCode).toBe(201);
    youthId = created.json().id;
  });

  afterAll(async () => {
    await deleteTestYouth(youthId);
    await deleteTestUser(adminUserId);
  });

  it('rejects staff, who can read youth profiles but not their history', async () => {
    const { userId } = await seedTestUser({ role: 'staff' });
    const session = await createTestSession(userId);

    const response = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/audit`, cookies: { session } });

    expect(response.statusCode).toBe(403);
    await deleteTestUser(userId);
  });

  it('rejects a malformed youth ID', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/youth/invalid/audit', cookies: { session: adminToken } });

    expect(response.statusCode).toBe(400);
  });

  it('returns the saves made from the profile', async () => {
    await app.inject({
      method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: { firstName: 'Audit', lastName: 'After' },
    });

    const response = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/audit`, cookies: { session: adminToken } });

    expect(response.statusCode).toBe(200);
    const save = { id: expect.any(String), createdAt: expect.any(String), createdBy: 'Test User' };
    expect(response.json()).toEqual([
      { ...save, action: 'edit', changes: [{ table: 'User', field: 'Last name', old: 'Before', new: 'After' }] },
      {
        ...save,
        action: 'create',
        changes: [
          { table: 'User', field: 'First name', old: null, new: 'Audit' },
          { table: 'User', field: 'Last name', old: null, new: 'Before' },
        ],
      },
    ]);
  });
});
