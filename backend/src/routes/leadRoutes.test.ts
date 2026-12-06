import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../tests/shared/app';
import { deleteTestUser, seedTestUser, sql } from '../../tests/shared/db';
import { generateToken } from '../../tests/shared/tokenHelpers';

const app = createApp();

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
    staffToken = generateToken(staff.userId, 'staff', staff.email);
    readOnlyToken = generateToken(staff.userId, 'staff', staff.email, ['read:outreach']);

    const youth = await seedTestUser({ email: `lead-routes-youth-${Date.now()}@test.local`, role: 'youth' });
    youthUserId = youth.userId;
    youthToken = generateToken(youth.userId, 'youth', youth.email);
  });

  afterEach(async () => {
    while (createdYouthIds.length) {
      await sql`DELETE FROM users WHERE id = ${createdYouthIds.pop()!}`;
    }
    await sql`DELETE FROM leads WHERE created_by = ${staffUserId}`;
  });

  afterAll(async () => {
    await deleteTestUser(youthUserId);
    await deleteTestUser(staffUserId);
  });

  it('enforces authentication and outreach permissions across lead and note endpoints', async () => {
    expect((await request(app).get('/api/leads')).status).toBe(401);
    expect((await request(app).get('/api/leads').set('Authorization', `Bearer ${youthToken}`)).status).toBe(403);
    expect((await request(app).post('/api/leads').set('Authorization', `Bearer ${youthToken}`).send(payload)).status).toBe(403);
    expect((await request(app).put('/api/leads/00000000-0000-4000-8000-000000000000').set('Authorization', `Bearer ${youthToken}`).send(payload)).status).toBe(403);
    expect((await request(app).get('/api/leads/00000000-0000-4000-8000-000000000000/notes').set('Authorization', `Bearer ${youthToken}`)).status).toBe(403);

    const created = await request(app).post('/api/leads').set('Authorization', `Bearer ${staffToken}`).send(payload);
    const note = await request(app).post(`/api/leads/${created.body.id}/notes`).set('Authorization', `Bearer ${staffToken}`).send({ details: 'Protected note.' });
    expect((await request(app).delete(`/api/leads/${created.body.id}/notes/${note.body.id}`).set('Authorization', `Bearer ${readOnlyToken}`)).status).toBe(403);
    expect(await sql`SELECT id FROM lead_notes WHERE id = ${note.body.id}`).toHaveLength(1);
  });

  it('validates lead payloads, filters, status transitions, and note inputs at the HTTP boundary', async () => {
    const emergency = await request(app).post('/api/leads').set('Authorization', `Bearer ${staffToken}`)
      .send({ ...payload, contactRelationship: 'emergency' });
    expect(emergency.status).toBe(400);
    expect(emergency.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    expect((await request(app).get('/api/leads?statuses=reviewed').set('Authorization', `Bearer ${staffToken}`)).status).toBe(400);
    expect((await request(app).get('/api/leads?submitterRoles=teacher').set('Authorization', `Bearer ${staffToken}`)).status).toBe(400);

    const created = await request(app).post('/api/leads').set('Authorization', `Bearer ${staffToken}`).send(payload);
    expect((await request(app).patch(`/api/leads/${created.body.id}/status`).set('Authorization', `Bearer ${staffToken}`).send({ status: 'new' })).status).toBe(400);
    expect((await request(app).patch(`/api/leads/${created.body.id}/status`).set('Authorization', `Bearer ${staffToken}`).send({ status: 'signed_up' })).status).toBe(400);
    expect((await request(app).post(`/api/leads/${created.body.id}/notes`).set('Authorization', `Bearer ${staffToken}`).send({ details: '   ' })).status).toBe(400);
    expect((await request(app).delete(`/api/leads/${created.body.id}/notes/not-a-uuid`).set('Authorization', `Bearer ${staffToken}`)).status).toBe(400);
  });

  it('wires lead CRUD, status updates, notes, and signup routes with expected status codes', async () => {
    const created = await request(app).post('/api/leads').set('Authorization', `Bearer ${staffToken}`).send(payload);
    expect(created.status).toBe(201);

    const listed = await request(app).get('/api/leads?paginate=true').set('Authorization', `Bearer ${staffToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.rows).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.id })]));

    const updated = await request(app).put(`/api/leads/${created.body.id}`).set('Authorization', `Bearer ${staffToken}`)
      .send({ ...payload, school: 'Updated School' });
    expect(updated.status).toBe(200);
    expect(updated.body.school).toBe('Updated School');

    const status = await request(app).patch(`/api/leads/${created.body.id}/status`).set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'contacted' });
    expect(status.status).toBe(200);
    expect(status.body.status).toBe('contacted');

    const note = await request(app).post(`/api/leads/${created.body.id}/notes`).set('Authorization', `Bearer ${staffToken}`)
      .send({ details: 'Called family.' });
    expect(note.status).toBe(201);
    expect((await request(app).put(`/api/leads/${created.body.id}/notes/${note.body.id}`).set('Authorization', `Bearer ${staffToken}`).send({ details: 'Updated note.' })).status).toBe(200);
    expect((await request(app).delete(`/api/leads/${created.body.id}/notes/${note.body.id}`).set('Authorization', `Bearer ${staffToken}`)).status).toBe(200);

    const signedUp = await request(app).post(`/api/leads/${created.body.id}/sign-up`).set('Authorization', `Bearer ${staffToken}`)
      .send({ programId: null, cycleId: null });
    expect(signedUp.status).toBe(201);
    createdYouthIds.push(signedUp.body.lead.convertedYouthId);
    expect(signedUp.body.lead.status).toBe('signed_up');

    const removable = await request(app).post('/api/leads').set('Authorization', `Bearer ${staffToken}`).send({ ...payload, youthFirstName: 'Removable' });
    expect((await request(app).delete(`/api/leads/${removable.body.id}`).set('Authorization', `Bearer ${staffToken}`)).status).toBe(200);
  });
});
