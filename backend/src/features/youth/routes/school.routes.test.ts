import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../../app.ts';
import { seedTestUser, deleteTestUser } from '../../../common/test/db.ts';
import { generateToken, deleteTestSchool, sql } from './schoolTestHelpers.ts';

const app = buildApp();

const baseSchool = { name: 'Test Secondary School' };

describe('Schools API', () => {
  let adminUserId: string;
  let adminToken: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `schools-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = generateToken(admin.userId, 'admin', admin.email);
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

    it('should require authentication', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', payload: baseSchool });
      expect(res.statusCode).toBe(401);
    });

    it('should create school with name only (200)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: `Name-Only School ${Date.now()}` } });
      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBeDefined();
      expect(res.json().name).toBeDefined();
      createdIds.push(res.json().id);
    });

    it('should allow staff with write:schools to create (200)', async () => {
      const staff = await seedTestUser({ email: `schools-staff-create-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staff.userId, 'staff', staff.email);

      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${staffToken}` }, payload: { name: `Staff Created School ${Date.now()}` } });
      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBeDefined();
      createdIds.push(res.json().id);

      await deleteTestUser(staff.userId);
    });

    it('should reject missing name (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: {} });
      expect(res.statusCode).toBe(400);
    });

    it('should reject empty name (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: '' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject name exceeding 200 characters (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: 'A'.repeat(201) } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject youth user (403)', async () => {
      const youth = await seedTestUser({ email: `schools-youth-create-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${youthToken}` }, payload: baseSchool });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // POST /api/schools — update (upsert with id)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('POST /api/schools — update', () => {
    let schoolId: string;

    beforeEach(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: `Update Target ${Date.now()}` } });
      schoolId = res.json().id;
    });

    afterEach(async () => {
      await deleteTestSchool(schoolId);
    });

    it('should update school name (200)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { id: schoolId, name: 'Updated Name' } });
      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe('Updated Name');
    });

    it('audits the created and renamed school', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { id: schoolId, name: `Renamed ${Date.now()}` } });
      expect(res.statusCode).toBe(200);

      const audits = await sql<{ action: string; oldData: unknown; newData: unknown }[]>`
        SELECT action, old_data, new_data
        FROM audit_log
        WHERE table_name = 'schools' AND record_id = ${schoolId}
        ORDER BY created_at
      `;
      expect(audits).toEqual([
        { action: 'INSERT', oldData: null, newData: expect.objectContaining({ id: schoolId }) },
        { action: 'UPDATE', oldData: expect.objectContaining({ id: schoolId }), newData: res.json() },
      ]);
    });

    it('should reject update with nonexistent id (404)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { id: '00000000-0000-0000-0000-000000000000', name: 'Ghost School' } });
      expect(res.statusCode).toBe(404);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DELETE /api/schools/:id
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('DELETE /api/schools/:id', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/schools/00000000-0000-0000-0000-000000000000' });
      expect(res.statusCode).toBe(401);
    });

    it('should delete a school (200)', async () => {
      const created = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: `To Delete ${Date.now()}` } });
      const schoolId = created.json().id;

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${schoolId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(200);
      expect(res.json().success).toBe(true);
    });

    it('audits the deleted school', async () => {
      const name = `Audited Delete ${Date.now()}`;
      const created = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name } });
      const schoolId = created.json().id;

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${schoolId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(200);

      const audits = await sql<{ action: string; userId: string; oldData: unknown; newData: unknown }[]>`
        SELECT action, user_id, old_data, new_data
        FROM audit_log
        WHERE table_name = 'schools' AND record_id = ${schoolId} AND action = 'DELETE'
      `;
      expect(audits).toEqual([{ action: 'DELETE', userId: adminUserId, oldData: { id: schoolId, name }, newData: null }]);
    });

    it('should allow staff with write:schools to delete (200)', async () => {
      const staff = await seedTestUser({ email: `schools-staff-del-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staff.userId, 'staff', staff.email);

      const created = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: `Staff Delete Target ${Date.now()}` } });

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${created.json().id}`, headers: { authorization: `Bearer ${staffToken}` } });
      expect(res.statusCode).toBe(200);

      await deleteTestUser(staff.userId);
    });

    it('keeps a school linked to youth (409)', async () => {
      const created = await app.inject({ method: 'POST', url: '/api/schools', headers: { authorization: `Bearer ${adminToken}` }, payload: { name: `Linked ${Date.now()}` } });
      const schoolId = created.json().id;
      const youth = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Linked', lastName: 'Youth', schoolId } });
      expect(youth.statusCode).toBe(201);

      const res = await app.inject({ method: 'DELETE', url: `/api/schools/${schoolId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(409);
      const [school] = await sql`SELECT id FROM schools WHERE id = ${schoolId}`;
      expect(school).toEqual({ id: schoolId });

      await deleteTestUser(youth.json().id);
      await deleteTestSchool(schoolId);
    });

    it('should return 404 for nonexistent id', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/schools/00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(404);
    });

    it('should reject youth user (403)', async () => {
      const youth = await seedTestUser({ email: `schools-youth-del-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'DELETE', url: '/api/schools/00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${youthToken}` } });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });
  });
});
