import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../../app.ts';
import { seedTestUser, deleteTestUser, sql } from '../../../../common/test/db.ts';
import { createTestSession, deleteTestYouth } from '../../../../common/test/fixtures/youthFixtures.ts';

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
    adminToken = await createTestSession(admin.userId);
  });

  afterAll(async () => {
    await deleteTestUser(adminUserId);
  });

  // GET /api/youth

  describe('GET /api/youth', () => {
    it.each(['cycleIds', 'schoolIds'])('rejects malformed %s and more than 20 selections', async field => {
      for (const value of ['invalid', Array.from({ length: 21 }, () => randomUUID()).join(',')]) {
        const response = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: adminToken }, query: { [field]: value } });
        expect(response.statusCode).toBe(400);
      }
    });

    it('should filter youth by search and comma-separated school selections', async () => {
      const surname = `SchoolList${Date.now()}`;
      const schoolIds: string[] = [];
      const youthIds: string[] = [];

      try {
        for (const name of ['East', 'West']) {
          const [school] = await sql<{ id: string }[]>`INSERT INTO schools (name) VALUES (${`${name} ${surname}`}) RETURNING id`;
          if (!school) throw new Error('Expected seeded school');
          schoolIds.push(school.id);
        }
        for (const [firstName, schoolId] of [['East', schoolIds[0]], ['West', schoolIds[1]], ['Unassigned', undefined]]) {
          const created = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, firstName, lastName: surname, schoolId } });
          expect(created.statusCode).toBe(201);
          youthIds.push(created.json().id);
        }
        const [eastYouthId, westYouthId] = youthIds;

        const res = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: adminToken }, query: { search: surname, schoolIds: schoolIds.join(',') } });

        expect(res.statusCode).toBe(200);
        expect(res.json().rows.map((youth: { id: string }) => youth.id).sort()).toEqual([eastYouthId, westYouthId].sort());
      } finally {
        for (const id of youthIds) await deleteTestYouth(id);
        for (const id of schoolIds) await sql`DELETE FROM schools WHERE id = ${id}`;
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

    it.each([
      ['a missing first name', { firstName: undefined }],
      ['a missing last name', { lastName: undefined }],
      ['an invalid login email', { email: 'not-an-email' }],
    ])('rejects %s', async (_problem, invalidFields) => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, ...invalidFields } });
      expect(res.statusCode).toBe(400);
    });

    it('lets staff save profiles but not invite youth', async () => {
      const staff = await seedTestUser({ role: 'staff' });
      const lastName = `StaffSaved${Date.now()}`;

      try {
        const cookies = { session: await createTestSession(staff.userId) };
        const profile = { ...baseYouth, lastName };
        const invited = { ...profile, email: 'youth@test.local' };

        const refusedCreate = await app.inject({ method: 'POST', url: '/api/youth', cookies, payload: invited });
        expect(refusedCreate.statusCode).toBe(403);
        expect(await sql`SELECT id FROM users WHERE last_name = ${lastName}`).toEqual([]);

        const created = await app.inject({ method: 'POST', url: '/api/youth', cookies, payload: profile });
        expect(created.statusCode).toBe(201);
        createdIds.push(created.json().id);

        const refusedEdit = await app.inject({ method: 'PUT', url: `/api/youth/${created.json().id}`, cookies, payload: { ...invited, firstName: 'Changed' } });
        expect(refusedEdit.statusCode).toBe(403);
        expect(await sql`SELECT first_name FROM users WHERE id = ${created.json().id}`).toEqual([{ firstName: baseYouth.firstName }]);
      } finally {
        while (createdIds.length) await deleteTestYouth(createdIds.pop()!);
        await deleteTestUser(staff.userId);
      }
    });

    it('should create youth with required fields only (201)', async () => {
      const lastName = `Required${Date.now()}`;
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, lastName } });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      createdIds.push(res.json().id);

      const listed = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: adminToken }, query: { search: lastName } });
      expect(listed.statusCode).toBe(200);
      expect(listed.json().rows).toEqual([res.json()]);
    });

    it('should create and invite a youth account when email is provided', async () => {
      const email = `new-youth-account-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, firstName: 'Invited', email } });

      expect(res.statusCode).toBe(201);
      expect(res.json().account).toEqual({ email, status: 'invited' });
      createdIds.push(res.json().id);
    });

    it('should create youth with addresses and contacts (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: {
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
  });

  // PUT /api/youth/:id

  describe('PUT /api/youth/:id', () => {
    let youthId: string;

    beforeEach(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, firstName: 'Original' } });
      youthId = res.json().id;
    });

    afterEach(async () => {
      await deleteTestYouth(youthId);
    });

    it('rejects a create request that names an existing youth', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', cookies: { session: adminToken }, payload: { ...baseYouth, id: youthId } });
      expect(res.statusCode).toBe(400);
    });

    it('should update an existing youth profile (200)', async () => {
      const lastName = `Updated${Date.now()}`;
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: { ...baseYouth, firstName: 'Updated', lastName } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json()).toEqual(expect.objectContaining({ id: youthId, firstName: 'Updated', lastName }));

      const listed = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: adminToken }, query: { search: lastName } });
      expect(listed.json().rows).toEqual([updateRes.json()]);
    });

    it('should add addresses on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: {
          ...baseYouth,
          addresses: [
            { address: '456 Oak Ave' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().addresses).toEqual([expect.objectContaining({ address: '456 Oak Ave' })]);
    });

    it('should add contacts on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: {
          ...baseYouth,
          contacts: [
            { phoneNumber: '4165559999', type: 'guardian' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().contacts).toEqual([expect.objectContaining({ phoneNumber: '4165559999', type: 'guardian' })]);
    });

    it('updates a saved contact in place and clears it when omitted (200)', async () => {
      const save = (contacts: object[]) => app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: { ...baseYouth, contacts } });
      const saved = await save([{ phoneNumber: ' 4165550100 ', type: 'guardian' }]);
      const [{ id }] = saved.json().contacts;
      expect(saved.json().contacts).toEqual([{ id, phoneNumber: '4165550100', type: 'guardian' }]);

      const updated = await save([{ id, phoneNumber: '4165550101', type: 'sibling' }]);
      expect(updated.statusCode).toBe(200);
      expect(updated.json().contacts).toEqual([{ id, phoneNumber: '4165550101', type: 'sibling' }]);

      const cleared = await save([]);
      expect(cleared.statusCode).toBe(200);
      expect(cleared.json().contacts).toBeNull();
    });

    it('should remove addresses when synced with empty array (200)', async () => {
      // First add an address
      await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: {
          ...baseYouth,
          addresses: [{ address: '789 Elm St' }],
        } });

      // Then sync with empty — should clear addresses
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, cookies: { session: adminToken }, payload: { ...baseYouth, addresses: [] } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().addresses).toBeNull();
    });
  });

  describe('Youth birth date writes', () => {
    const profile = { firstName: 'Required', lastName: 'Birthday', dateOfBirth: '2012-06-15' };
    let youthId: string;
    let legacyId: string;
    let today: string;
    let tomorrow: string;
    let yesterday: string;
    const createdIds: string[] = [];

    /**
     * Sends a profile create, or an update when the body names an existing youth, as the test administrator.
     * @param body - Request fields, including deliberately invalid fields in validation tests.
     * @example saveProfile(profile) // profile creation response
     * @example saveProfile({ ...profile, id: youthId }) // PUT /api/youth/:id response
     */
    const saveProfile = ({ id, ...body }: { id?: string; [field: string]: unknown }) => app.inject({
      method: id ? 'PUT' : 'POST',
      url: id ? `/api/youth/${id}` : '/api/youth',
      cookies: { session: adminToken },
      payload: body,
    });

    beforeAll(async () => {
      const response = await saveProfile(profile);
      expect(response.statusCode).toBe(201);
      youthId = response.json().id;
      createdIds.push(youthId);

      const legacy = await seedTestUser({ role: 'youth' });
      legacyId = legacy.userId;
      createdIds.push(legacyId);
      await sql`INSERT INTO youth_profiles (user_id) VALUES (${legacyId})`;
      const [dates] = await sql<{ today: string; tomorrow: string; yesterday: string }[]>`
        SELECT CURRENT_DATE::text AS today,
          (CURRENT_DATE + 1)::text AS tomorrow,
          (CURRENT_DATE - 1)::text AS yesterday
      `;
      if (!dates) throw new Error('Expected seeded dates');
      ({ today, tomorrow, yesterday } = dates);
    });

    afterAll(async () => {
      for (const id of createdIds) await deleteTestYouth(id);
    });

    it('rejects missing and non-youth update targets', async () => {
      const missingId = '00000000-0000-4000-8000-000000000000';

      for (const id of [missingId, adminUserId]) {
        const response = await saveProfile({ ...profile, id });
        expect(response.statusCode).toBe(404);
        expect(response.json().error).toBe('Youth profile not found');
      }
    });

    describe.each(['create', 'edit'])('full profile %s', operation => {
      it.each(['', '15-06-2012', '2012-02-30', '0000-01-01'])('rejects an invalid supplied birth date %p', async dateOfBirth => {
        const response = await saveProfile({ ...profile, ...(operation === 'edit' ? { id: youthId } : {}), dateOfBirth });
        expect(response.statusCode).toBe(400);
      });

      it('rejects today and future dates in Toronto', async () => {
        for (const dateOfBirth of [today, tomorrow]) {
          const response = await saveProfile({ ...profile, ...(operation === 'edit' ? { id: youthId } : {}), dateOfBirth });
          expect(response.statusCode).toBe(400);
        }
      });

      it.each(['yesterday', '1980-01-01'])('accepts a real past date without age restrictions: %s', async value => {
        const dateOfBirth = value === 'yesterday' ? yesterday : value;
        const response = await saveProfile({ ...profile, ...(operation === 'edit' ? { id: youthId } : {}), dateOfBirth });
        expect(response.statusCode).toBe(operation === 'create' ? 201 : 200);
        if (operation === 'create') createdIds.push(response.json().id);
        expect(response.json().dateOfBirth).toBe(dateOfBirth);
        if (operation === 'edit') {
          expect((await saveProfile({ ...profile, id: youthId })).statusCode).toBe(200);
        }
      });
    });

    describe('temporarily optional backend birth dates', () => {
      it.each([undefined, null])('creates a profile with unknown DOB %p', async dateOfBirth => {
        const response = await saveProfile({ ...profile, dateOfBirth });
        expect(response.statusCode).toBe(201);
        createdIds.push(response.json().id);
        expect(response.json().dateOfBirth).toBeNull();
      });

      it('preserves known DOB when omitted and clears it only when sent as null', async () => {
        const omitted = await saveProfile({ id: youthId, firstName: profile.firstName, lastName: profile.lastName });
        expect(omitted.statusCode).toBe(200);
        expect(omitted.json().dateOfBirth).toBe(profile.dateOfBirth);

        const cleared = await saveProfile({ ...profile, id: youthId, dateOfBirth: null });
        expect(cleared.statusCode).toBe(200);
        expect(cleared.json().dateOfBirth).toBeNull();
        expect((await saveProfile({ ...profile, id: youthId })).statusCode).toBe(200);
      });

      it('edits a legacy profile without requiring an unknown DOB', async () => {
        const response = await saveProfile({ id: legacyId, firstName: 'Legacy', lastName: 'Updated' });
        expect(response.statusCode).toBe(200);
        expect(response.json().dateOfBirth).toBeNull();
        expect(response.json().firstName).toBe('Legacy');
      });
    });

    it('rejects emergency as a contact relationship', async () => {
      const contacts = [{ phoneNumber: '4165550100', type: 'emergency' }];

      expect((await saveProfile({ ...profile, contacts })).statusCode).toBe(400);
    });
  });
});
