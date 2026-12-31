import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { seedTestUser, deleteTestUser } from '../../../../common/test/db.ts';
import { createTestSession, deleteTestSchool, sql } from '../../../../common/test/fixtures/schoolFixtures.ts';

const app = buildApp();

const baseSchool = { name: 'Test Secondary School' };

describe('Schools API', () => {
  let adminUserId: string;
  let adminToken: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `schools-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = await createTestSession(admin.userId);
  });

  afterAll(async () => {
    await deleteTestUser(adminUserId);
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // POST /api/schools — create
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('POST /api/schools — create', () => {
    const createdIds: string[] = [];

    afterAll(async () => {
      for (const id of createdIds) {
        await deleteTestSchool(id);
      }
    });

    it('should reject youth user (403)', async () => {
      const youth = await seedTestUser({ email: `schools-youth-create-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = await createTestSession(youth.userId);

      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: youthToken }, payload: baseSchool });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });

    it('should reject missing name (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: {} });
      expect(res.statusCode).toBe(400);
    });

    it('should reject empty name (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name: '' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject name exceeding 200 characters (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name: 'A'.repeat(201) } });
      expect(res.statusCode).toBe(400);
    });

    it('should create school with name only (201)', async () => {
      const name = `Name-Only School ${Date.now()}`;
      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name } });
      expect(res.statusCode).toBe(201);
      expect(res.json()).toEqual({ id: expect.any(String), name });
      createdIds.push(res.json().id);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PUT /api/schools/:id — update
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('PUT /api/schools/:id — update', () => {
    let schoolId: string;

    beforeEach(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name: `Update Target ${Date.now()}` } });
      schoolId = res.json().id;
    });

    afterEach(async () => {
      await deleteTestSchool(schoolId);
    });

    it('should reject youth user (403)', async () => {
      const youth = await seedTestUser({ email: `schools-youth-update-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = await createTestSession(youth.userId);

      const res = await app.inject({ method: 'PUT', url: `/api/schools/${schoolId}`, cookies: { session: youthToken }, payload: baseSchool });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });

    it('should reject invalid school ID parameter (400)', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/schools/not-a-uuid', cookies: { session: adminToken }, payload: { name: 'Bad ID' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject update with nonexistent id (404)', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/schools/00000000-0000-0000-0000-000000000000', cookies: { session: adminToken }, payload: { name: 'Ghost School' } });
      expect(res.statusCode).toBe(404);
    });

    it('renames the school', async () => {
      const name = `Renamed ${Date.now()}`;
      const res = await app.inject({ method: 'PUT', url: `/api/schools/${schoolId}`, cookies: { session: adminToken }, payload: { name } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ id: schoolId, name });
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DELETE /api/schools/:id
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('DELETE /api/schools/:id', () => {
    it('should reject youth user (403)', async () => {
      const youth = await seedTestUser({ email: `schools-youth-del-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = await createTestSession(youth.userId);

      const res = await app.inject({ method: 'DELETE', url: '/api/schools/00000000-0000-0000-0000-000000000000', cookies: { session: youthToken } });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });

    it('should return 404 for nonexistent id', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/schools/00000000-0000-0000-0000-000000000000', cookies: { session: adminToken } });
      expect(res.statusCode).toBe(404);
    });

    it('rejects deleting a school linked to youth (409)', async () => {
      const created = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name: `Linked ${Date.now()}` } });
      const schoolId = created.json().id;
      const youth = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { firstName: 'Linked', lastName: 'Youth', schoolId } });
      expect(youth.statusCode).toBe(201);

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${schoolId}`, cookies: { session: adminToken } });
      expect(res.statusCode).toBe(409);

      await deleteTestUser(youth.json().id);
      await deleteTestSchool(schoolId);
    });

    it('deletes an unlinked school', async () => {
      const created = await app.inject({ method: 'POST', url: '/api/schools', cookies: { session: adminToken }, payload: { name: `Unlinked Delete ${Date.now()}` } });
      const schoolId = created.json().id;

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${schoolId}`, cookies: { session: adminToken } });
      expect(res.statusCode).toBe(204);
      expect(res.body).toBe('');
      expect(await sql`SELECT id FROM schools WHERE id = ${schoolId}`).toHaveLength(0);
    });
  });
});
