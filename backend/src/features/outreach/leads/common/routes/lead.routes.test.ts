import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Lead routes HTTP boundary', () => {
  let staffUserId: string;
  let staffToken: string;
  let readOnlyToken: string;
  let youthUserId: string;
  let youthToken: string;
  const createdYouthIds: string[] = [];

  const payload = {
    youthFirstName: 'Route',
    youthLastName: 'Prospect',
    dateOfBirth: '2012-01-01',
    school: 'Community School',
    contactPhoneNumber: '416-555-0199',
    contactRelationship: 'guardian',
    discoverySource: 'community_outreach',
    notes: 'Met at event',
  };

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `lead-routes-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUserId = staff.userId;
    staffToken = await createTestSession(staff.userId);
    readOnlyToken = await createTestSession(staff.userId, ['read:outreach']);

    const youth = await seedTestUser({ email: `lead-routes-youth-${Date.now()}@test.local`, role: 'youth' });
    youthUserId = youth.userId;
    youthToken = await createTestSession(youth.userId);
  });

  afterEach(async () => {
    while (createdYouthIds.length) {
      const youthId = createdYouthIds.pop()!;
      await sql`DELETE FROM youth_profile_notes WHERE youth_id = ${youthId}`;
      await sql`DELETE FROM users WHERE id = ${youthId}`;
    }
    await sql`DELETE FROM lead_notes WHERE lead_id IN (SELECT id FROM leads WHERE created_by = ${staffUserId})`;
    await sql`DELETE FROM leads WHERE created_by = ${staffUserId}`;
  });

  afterAll(async () => {
    await deleteTestUser(youthUserId);
    await deleteTestUser(staffUserId);
  });

  it('enforces outreach permissions across lead and note endpoints', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/leads', cookies: { session: youthToken } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: youthToken }, payload: payload })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PUT', url: '/api/leads/00000000-0000-4000-8000-000000000000', cookies: { session: youthToken }, payload: payload })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/leads/00000000-0000-4000-8000-000000000000/notes', cookies: { session: youthToken } })).statusCode).toBe(403);

    const created = await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: staffToken }, payload: payload });
    const note = await app.inject({ method: 'POST', url: `/api/leads/${created.json().id}/notes`, cookies: { session: staffToken }, payload: { details: 'Protected note.' } });
    expect((await app.inject({ method: 'DELETE', url: `/api/leads/${created.json().id}/notes/${note.json().id}`, cookies: { session: readOnlyToken } })).statusCode).toBe(403);
  });

  it('validates lead payloads, filters, status transitions, and note inputs at the HTTP boundary', async () => {
    const emergency = await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: staffToken }, payload: { ...payload, contactRelationship: 'emergency' } });
    expect(emergency.statusCode).toBe(400);
    expect(emergency.json().details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    expect((await app.inject({ method: 'GET', url: '/api/leads?statuses=reviewed', cookies: { session: staffToken } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/leads?submitterRoles=teacher', cookies: { session: staffToken } })).statusCode).toBe(400);

    const created = await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: staffToken }, payload: payload });
    expect((await app.inject({ method: 'PATCH', url: `/api/leads/${created.json().id}/status`, cookies: { session: staffToken }, payload: { status: 'new' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PATCH', url: `/api/leads/${created.json().id}/status`, cookies: { session: staffToken }, payload: { status: 'signed_up' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/leads/${created.json().id}/notes`, cookies: { session: staffToken }, payload: { details: '   ' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: `/api/leads/${created.json().id}/notes/not-a-uuid`, cookies: { session: staffToken } })).statusCode).toBe(400);
  });

  it('wires lead CRUD, status updates, notes, and signup routes with expected status codes', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: staffToken }, payload: payload });
    expect(created.statusCode).toBe(201);

    const listed = await app.inject({ method: 'GET', url: '/api/leads', cookies: { session: staffToken } });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().rows).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.json().id })]));

    const updated = await app.inject({ method: 'PUT', url: `/api/leads/${created.json().id}`, cookies: { session: staffToken }, payload: { ...payload, school: 'Updated School' } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().school).toBe('Updated School');

    const status = await app.inject({ method: 'PATCH', url: `/api/leads/${created.json().id}/status`, cookies: { session: staffToken }, payload: { status: 'contacted' } });
    expect(status.statusCode).toBe(200);
    expect(status.json().status).toBe('contacted');

    const note = await app.inject({ method: 'POST', url: `/api/leads/${created.json().id}/notes`, cookies: { session: staffToken }, payload: { details: 'Called family.' } });
    expect(note.statusCode).toBe(201);
    expect((await app.inject({ method: 'PUT', url: `/api/leads/${created.json().id}/notes/${note.json().id}`, cookies: { session: staffToken }, payload: { details: 'Updated note.' } })).statusCode).toBe(200);
    const deletedNote = await app.inject({ method: 'DELETE', url: `/api/leads/${created.json().id}/notes/${note.json().id}`, cookies: { session: staffToken } });
    expect(deletedNote.statusCode).toBe(204);
    expect(deletedNote.body).toBe('');

    const signedUp = await app.inject({ method: 'POST', url: `/api/leads/${created.json().id}/sign-up`, cookies: { session: staffToken }, payload: { programId: null, cycleId: null } });
    expect(signedUp.statusCode).toBe(201);
    createdYouthIds.push(signedUp.json().lead.convertedYouthId);
    expect(signedUp.json().lead.status).toBe('signed_up');

    const removable = await app.inject({ method: 'POST', url: '/api/leads', cookies: { session: staffToken }, payload: { ...payload, youthFirstName: 'Removable' } });
    const deletedLead = await app.inject({ method: 'DELETE', url: `/api/leads/${removable.json().id}`, cookies: { session: staffToken } });
    expect(deletedLead.statusCode).toBe(204);
    expect(deletedLead.body).toBe('');
  });
});
