import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../app.ts';
import { seedTestUser, deleteTestUser, sql } from '../../../common/test/db.ts';
import { generateToken, deleteTestYouth } from './youthTestHelpers.ts';

const app = buildApp();

const baseYouth = {
  firstName: 'Jamie',
  lastName: 'Test',
  dateOfBirth: '2012-06-15',
};

describe('Youth API', () => {
  let adminUserId: string;
  let adminToken: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `youth-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = generateToken(admin.userId, 'admin', admin.email);
  });

  afterAll(async () => {
    await deleteTestUser(adminUserId);
  });

  // GET /api/youth

  describe('GET /api/youth', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/youth' });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/token/i);
    });

    it('should reject youth user access (403)', async () => {
      const youth = await seedTestUser({ email: `youth-user-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${youthToken}` } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/permission/i);

      await deleteTestUser(youth.userId);
    });

    it('should filter youth by search and comma-separated school selections', async () => {
      const surname = `SchoolList${Date.now()}`;
      const schoolIds: string[] = [];
      const youthIds: string[] = [];

      try {
        for (const name of ['East', 'West']) {
          const [school] = await sql<{ id: string }[]>`INSERT INTO schools (name) VALUES (${`${name} ${surname}`}) RETURNING id`;
          schoolIds.push(school.id);
        }
        for (const [firstName, schoolId] of [['East', schoolIds[0]], ['West', schoolIds[1]], ['Unassigned', undefined]]) {
          const created = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName, lastName: surname, schoolId } });
          expect(created.statusCode).toBe(201);
          youthIds.push(created.json().id);
        }
        const [eastYouthId, westYouthId] = youthIds;

        const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { search: surname, schoolIds: schoolIds.join(',') } });

        expect(res.statusCode).toBe(200);
        expect(res.json().rows.map((youth: { id: string }) => youth.id).sort()).toEqual([eastYouthId, westYouthId].sort());
      } finally {
        for (const id of youthIds) await deleteTestYouth(id);
        for (const id of schoolIds) await sql`DELETE FROM schools WHERE id = ${id}`;
      }
    });

    it.each(['cycleIds', 'schoolIds'])('rejects malformed %s and more than 20 selections', async field => {
      for (const value of ['invalid', Array.from({ length: 21 }, () => randomUUID()).join(',')]) {
        const response = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { [field]: value } });
        expect(response.statusCode).toBe(400);
      }
    });
  });

  // POST /api/youth (Create)

  describe('POST /api/youth — create', () => {
    const createdIds: string[] = [];

    afterAll(async () => {
      for (const id of createdIds) {
        await deleteTestYouth(id);
      }
    });

    it('should require authentication', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', payload: baseYouth });
      expect(res.statusCode).toBe(401);
    });

    it('should create youth with required fields only (201)', async () => {
      const lastName = `Required${Date.now()}`;
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, lastName } });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      createdIds.push(res.json().id);

      const direct = await app.inject({ method: 'GET', url: `/api/youth?id=${res.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(direct.statusCode).toBe(200);
      expect(direct.json()).toEqual(res.json());

      const listed = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { search: lastName } });
      expect(listed.statusCode).toBe(200);
      expect(listed.json().rows).toEqual([res.json()]);
    });

    it('should create and invite a youth account when email is provided', async () => {
      const email = `new-youth-account-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Invited', email } });

      expect(res.statusCode).toBe(201);
      expect(res.json().account).toEqual({ email, status: 'invited' });
      createdIds.push(res.json().id);
    });

    it('should create youth with addresses and contacts (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          firstName: 'Alex',
          addresses: [{ address: '123 Main St' }],
          contacts: [{ phoneNumber: '4165551234', type: 'parent' }],
        } });
      expect(res.statusCode).toBe(201);
      createdIds.push(res.json().id);
      expect(res.json().addresses).toEqual([expect.objectContaining({ address: '123 Main St' })]);
      expect(res.json().contacts).toEqual([expect.objectContaining({ phoneNumber: '4165551234', type: 'parent' })]);
    });

    it('should reject missing firstName (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: undefined } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject missing lastName (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, lastName: undefined } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject an invalid login email (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, email: 'not-an-email' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject youth user from creating (403)', async () => {
      const youth = await seedTestUser({ email: `youth-create-block-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${youthToken}` }, payload: baseYouth });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });
  });

  // GET /api/youth?id=uuid

  describe('GET /api/youth?id=uuid', () => {
    it('should reject a nonexistent required profile (404)', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/youth?id=00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(404);
      expect(res.json().error).toBe('Youth profile not found');
    });
  });

  // PUT /api/youth/:id

  describe('PUT /api/youth/:id', () => {
    let youthId: string;

    beforeEach(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Original' } });
      youthId = res.json().id;
    });

    afterEach(async () => {
      await deleteTestYouth(youthId);
    });

    it('should update an existing youth profile (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Updated', lastName: 'Name' } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().id).toBe(youthId);

      // Verify the change persisted
      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().firstName).toBe('Updated');
    });

    it('should add addresses on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          addresses: [
            { address: '456 Oak Ave' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().addresses).toHaveLength(1);
      expect(getRes.json().addresses[0]).toEqual(expect.objectContaining({
        address: '456 Oak Ave',
      }));
    });

    it('should add contacts on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          contacts: [
            { phoneNumber: '4165559999', type: 'guardian' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().contacts).toHaveLength(1);
      expect(getRes.json().contacts[0]).toEqual(expect.objectContaining({
        phoneNumber: '4165559999',
        type: 'guardian',
      }));
    });

    it('should remove addresses when synced with empty array (200)', async () => {
      // First add an address
      await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          addresses: [{ address: '789 Elm St' }],
        } });

      // Then sync with empty — should clear addresses
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, addresses: [] } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().addresses).toBeNull();
    });

    it('rejects a create request that names an existing youth', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, id: youthId } });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Youth profile notes', () => {
    let youthId: string;
    beforeAll(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Notes' } });
      youthId = res.json().id;
    });
    afterAll(async () => { await deleteTestYouth(youthId); });

    it('requires authentication and profile permissions', async () => {
      const unauthenticated = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes` });
      expect(unauthenticated.statusCode).toBe(401);

      const youthUser = await seedTestUser({ email: `profile-notes-youth-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youthUser.userId, 'youth', youthUser.email);
      const forbidden = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${youthToken}` } });
      expect(forbidden.statusCode).toBe(403);
      await deleteTestUser(youthUser.userId);
    });

    it('rejects invalid note input', async () => {
      const invalidCategory = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'private', details: 'Test' } });
      expect(invalidCategory.statusCode).toBe(400);

      const emptyNote = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: '   ' } });
      expect(emptyNote.statusCode).toBe(400);
    });

    it('does not allow a note id to be used through another youth profile', async () => {
      const otherYouth = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'OtherNotes' } });
      const created = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: 'Scoped note' } });

      const update = await app.inject({ method: 'PUT', url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: 'Moved note' } });
      expect(update.statusCode).toBe(404);

      const remove = await app.inject({ method: 'DELETE', url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(remove.statusCode).toBe(404);

      await sql`DELETE FROM youth_profile_notes WHERE id = ${created.json().id}`;
      await deleteTestYouth(otherYouth.json().id);
    });

    it('creates, lists, updates, and deletes typed notes', async () => {
      const created = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
        category: 'health', details: 'Avoid peanuts',
      } });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toEqual(expect.objectContaining({ youthId, category: 'health', details: 'Avoid peanuts' }));

      const listed = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(listed.json()).toHaveLength(1);

      const updated = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
        category: 'preference', details: 'Prefers apples',
      } });
      expect(updated.json()).toEqual(expect.objectContaining({ category: 'preference', details: 'Prefers apples' }));

      const deleted = await app.inject({ method: 'DELETE', url: `/api/youth/${youthId}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(deleted.statusCode).toBe(204);
      expect(deleted.body).toBe('');
      const empty = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(empty.json()).toEqual([]);
    });
  });
});
