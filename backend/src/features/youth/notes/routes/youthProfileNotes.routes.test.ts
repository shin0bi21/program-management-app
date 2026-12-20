import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { deleteTestYouth, generateToken } from '../../../../common/test/fixtures/youthFixtures.ts';

const app = buildApp();

const baseYouth = {
  firstName: 'Notes',
  lastName: 'Test',
  dateOfBirth: '2012-06-15',
};

describe('Youth profile notes API', () => {
  let adminUserId: string;
  let adminToken: string;
  let youthId: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `profile-notes-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = generateToken(admin.userId, 'admin', admin.email);

    const res = await app.inject({
      method: 'POST',
      url: '/api/youth',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: baseYouth,
    });
    expect(res.statusCode).toBe(201);
    youthId = res.json().id;
  });

  afterAll(async () => {
    await deleteTestYouth(youthId);
    await deleteTestUser(adminUserId);
  });

  it('requires authentication and profile permissions', async () => {
    const unauthenticated = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes` });
    expect(unauthenticated.statusCode).toBe(401);

    const youthUser = await seedTestUser({ email: `profile-notes-youth-${Date.now()}@test.local`, role: 'youth' });
    const youthToken = generateToken(youthUser.userId, 'youth', youthUser.email);
    const forbidden = await app.inject({
      method: 'GET',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${youthToken}` },
    });
    expect(forbidden.statusCode).toBe(403);
    await deleteTestUser(youthUser.userId);
  });

  it('rejects invalid note input', async () => {
    const invalidCategory = await app.inject({
      method: 'POST',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'private', details: 'Test' },
    });
    expect(invalidCategory.statusCode).toBe(400);

    const emptyNote = await app.inject({
      method: 'POST',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'general', details: '   ' },
    });
    expect(emptyNote.statusCode).toBe(400);
  });

  it('does not allow a note id to be used through another youth profile', async () => {
    const otherYouth = await app.inject({
      method: 'POST',
      url: '/api/youth',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { ...baseYouth, firstName: 'OtherNotes' },
    });
    const created = await app.inject({
      method: 'POST',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'general', details: 'Scoped note' },
    });

    const update = await app.inject({
      method: 'PUT',
      url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'general', details: 'Moved note' },
    });
    expect(update.statusCode).toBe(404);

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(remove.statusCode).toBe(404);

    await sql`DELETE FROM youth_profile_notes WHERE id = ${created.json().id}`;
    await deleteTestYouth(otherYouth.json().id);
  });

  it('creates, lists, updates, and deletes typed notes', async () => {
    const created = await app.inject({
      method: 'POST',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'health', details: 'Avoid peanuts' },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual(expect.objectContaining({ youthId, category: 'health', details: 'Avoid peanuts' }));

    const listed = await app.inject({
      method: 'GET',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(listed.json()).toHaveLength(1);

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/youth/${youthId}/notes/${created.json().id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { category: 'preference', details: 'Prefers apples' },
    });
    expect(updated.json()).toEqual(expect.objectContaining({ category: 'preference', details: 'Prefers apples' }));

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/youth/${youthId}/notes/${created.json().id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe('');
    const empty = await app.inject({
      method: 'GET',
      url: `/api/youth/${youthId}/notes`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(empty.json()).toEqual([]);
  });
});
