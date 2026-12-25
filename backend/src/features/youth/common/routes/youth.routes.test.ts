import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../../app.ts';
import { seedTestUser, deleteTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken, deleteTestYouth } from '../../../../common/test/fixtures/youthFixtures.ts';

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
          if (!school) throw new Error('Expected seeded school');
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

  describe('Youth birth date writes and focused contacts', () => {
    const profile = { firstName: 'Required', lastName: 'Birthday', dateOfBirth: '2012-06-15' };
    let youthId: string;
    let legacyId: string;
    let schoolId: string;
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
      headers: { authorization: `Bearer ${adminToken}` },
      payload: body,
    });
    /**
     * Sends a focused contact replacement request for one youth.
     * @param body - Replacement contact list or deliberately invalid request fields.
     * @param id - Youth ID to update; defaults to the legacy profile fixture.
     * @param token - Authentication token to use; defaults to the test administrator's token.
     * @example saveContacts({ contacts: [] }) // clears the legacy profile's contacts
     */
    const saveContacts = (body: object, id = legacyId, token = adminToken) => app.inject({
      method: 'PUT',
      url: `/api/youth/${id}/contacts`,
      headers: { authorization: `Bearer ${token}` },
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
      const [school] = await sql<{ id: string }[]>`
        INSERT INTO schools (name) VALUES (${`Focused contacts ${Date.now()}`}) RETURNING id
      `;
      if (!school) throw new Error('Expected seeded school');
      schoolId = school.id;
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
      if (schoolId) await sql`DELETE FROM schools WHERE id = ${schoolId}`;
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

    it('rejects emergency as a relationship in both profile and focused contact writes', async () => {
      const contacts = [{ phoneNumber: '4165550100', type: 'emergency' }];

      expect((await saveProfile({ ...profile, contacts })).statusCode).toBe(400);
      expect((await saveContacts({ contacts })).statusCode).toBe(400);
    });

    describe('PUT /api/youth/:id/contacts', () => {
      it('requires authentication and the explicit write capability', async () => {
        const unauthenticated = await app.inject({ method: 'PUT', url: `/api/youth/${legacyId}/contacts`, payload: { contacts: [] } });
        expect(unauthenticated.statusCode).toBe(401);
        const readOnlyToken = generateToken(adminUserId, 'admin', undefined, ['read:youth_profiles']);
        expect((await saveContacts({ contacts: [] }, legacyId, readOnlyToken)).statusCode).toBe(403);
      });

      it('validates the youth identifier and reports missing profiles', async () => {
        expect((await saveContacts({ contacts: [] }, 'invalid')).statusCode).toBe(400);
        expect((await saveContacts({ contacts: [] }, '00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
      });

      it.each([
        {},
        { contacts: null },
        { contacts: [{ phoneNumber: '' }] },
        { contacts: [{ phoneNumber: '4165550100', type: 'other' }] },
        { contacts: [{ id: 'invalid', phoneNumber: '4165550100' }] },
        { contacts: [], dateOfBirth: '2012-06-15' },
      ])('rejects invalid or unrelated contact command data %p', async body => {
        expect((await saveContacts(body)).statusCode).toBe(400);
      });

      it('updates and clears contacts on a legacy profile without clearing or requiring its birth date', async () => {
        const saved = await saveContacts({ contacts: [{ phoneNumber: ' 4165550100 ', type: 'guardian' }] });
        expect(saved.statusCode).toBe(200);
        expect(saved.json()).toEqual(expect.objectContaining({
          id: legacyId,
          dateOfBirth: null,
          contacts: [expect.objectContaining({ phoneNumber: '4165550100', type: 'guardian' })],
        }));

        const contactId = saved.json().contacts[0].id;
        const updated = await saveContacts({ contacts: [{ id: contactId, phoneNumber: '4165550101', type: 'sibling' }] });
        expect(updated.statusCode).toBe(200);
        expect(updated.json().contacts).toEqual([
          expect.objectContaining({ id: contactId, phoneNumber: '4165550101', type: 'sibling' }),
        ]);
        const cleared = await saveContacts({ contacts: [] });
        expect(cleared.statusCode).toBe(200);
        expect(cleared.json().contacts).toBeNull();
        expect(cleared.json().dateOfBirth).toBeNull();
      });

      it.each(['foreign', 'inactive', 'nonexistent', 'duplicate'] as const)('rejects %s contact IDs', async invalidKind => {
        const target = await saveProfile({
          ...profile,
          contacts: [
            { phoneNumber: '4165550300', type: 'parent' },
            { phoneNumber: '4165550301', type: 'guardian' },
            { phoneNumber: '4165550302', type: 'sibling' },
          ],
        });
        expect(target.statusCode).toBe(201);
        createdIds.push(target.json().id);

        const foreign = await saveProfile({
          ...profile,
          contacts: [{ phoneNumber: '4165550303', type: 'parent' }],
        });
        expect(foreign.statusCode).toBe(201);
        createdIds.push(foreign.json().id);

        /**
         * Finds a contact ID in the successfully created target profile.
         * @param phoneNumber - Phone number of a contact included in the creation request.
         * @example contactIdFor('4165550300') // ID of the first saved contact
         */
        const contactIdFor = (phoneNumber: string) => target.json().contacts.find(
          (contact: { phoneNumber: string }) => contact.phoneNumber === phoneNumber,
        ).id as string;
        const retainedId = contactIdFor('4165550300');
        const omittedId = contactIdFor('4165550301');
        const inactiveId = contactIdFor('4165550302');
        const prepared = await saveContacts({ contacts: [
          { id: retainedId, phoneNumber: '4165550300', type: 'parent' },
          { id: omittedId, phoneNumber: '4165550301', type: 'guardian' },
        ] }, target.json().id);
        expect(prepared.statusCode).toBe(200);
        expect(prepared.json().contacts.map((contact: { id: string }) => contact.id).sort())
          .toEqual([retainedId, omittedId].sort());

        const invalidId = ({
          foreign: foreign.json().contacts[0].id,
          inactive: inactiveId,
          nonexistent: '00000000-0000-4000-8000-000000000000',
          duplicate: retainedId,
        })[invalidKind];

        const response = await saveContacts({ contacts: [
          { phoneNumber: '4165550399', type: 'parent' },
          { id: retainedId, phoneNumber: '4165550310', type: 'guardian' },
          { id: invalidId, phoneNumber: '4165550311', type: 'sibling' },
        ] }, target.json().id);

        expect(response.statusCode).toBe(invalidKind === 'duplicate' ? 400 : 404);
        if (invalidKind === 'duplicate') {
          expect(response.json().details).toEqual(expect.arrayContaining([
            expect.objectContaining({ field: 'body.contacts' }),
          ]));
        } else {
          expect(response.json().error).toBe('One or more youth contacts were not found');
        }
      });

      it('preserves authoritative profile fields changed before a focused contact save', async () => {
        const target = await saveProfile(profile);
        expect(target.statusCode).toBe(201);
        const targetId = target.json().id;
        createdIds.push(targetId);

        const authoritative = await saveProfile({
          ...profile, id: targetId, firstName: 'Authoritative', lastName: 'Changed',
          dateOfBirth: '2000-01-01', schoolId,
          addresses: [{ address: '123 Current Street' }],
        });
        expect(authoritative.statusCode).toBe(200);

        const focused = await saveContacts({ contacts: [{ phoneNumber: '4165550200', type: 'parent' }] }, targetId);
        expect(focused.statusCode).toBe(200);
        for (const field of ['firstName', 'lastName', 'dateOfBirth', 'schoolId', 'schoolName', 'addresses']) {
          expect(focused.json()[field]).toEqual(authoritative.json()[field]);
        }
        expect(focused.json().contacts).toEqual([expect.objectContaining({ phoneNumber: '4165550200' })]);
        const reread = await app.inject({ method: 'GET', url: `/api/youth?id=${targetId}`, headers: { authorization: `Bearer ${adminToken}` } });
        expect(reread.json()).toEqual(focused.json());
      });
    });
  });
});
