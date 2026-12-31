import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Session saves', () => {
  let adminId: string;
  let adminToken: string;
  let youthId: string;
  let programId: string;
  let cycleId: string;
  let sessionId: string;
  let date: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ role: 'admin' });
    adminId = admin.userId;
    adminToken = await createTestSession(adminId);
    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, enrollment_required) VALUES (${`Session saves ${randomUUID()}`}, false) RETURNING id
    `;
    if (!program) throw new Error('Expected seeded program');
    programId = program.id;
    const [dates] = await sql<{ startsOn: string; endsOn: string; date: string }[]>`
      SELECT (CURRENT_DATE - 30)::text AS starts_on, (CURRENT_DATE + 30)::text AS ends_on, (CURRENT_DATE - 1)::text AS date
    `;
    if (!dates) throw new Error('Expected schedule dates');
    date = dates.date;
    ({ cycleId } = await seedTestProgramCycle({ programId, startsOn: dates.startsOn, endsOn: dates.endsOn }));
  });

  afterEach(async () => {
    await sql`DELETE FROM attendance_records WHERE youth_id = ${youthId}`;
    await sql`DELETE FROM session_notes WHERE session_id IN (SELECT id FROM program_sessions WHERE program_id = ${programId})`;
    await sql`DELETE FROM session_attachments WHERE session_id IN (SELECT id FROM program_sessions WHERE program_id = ${programId})`;
    await sql`DELETE FROM program_sessions WHERE program_id = ${programId}`;
  });

  afterAll(async () => {
    await deleteTestProgramCycle(programId, cycleId);
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(youthId);
    await deleteTestUser(adminId);
  });

  /** Creates a session through the API. @example await createSession() */
  async function createSession() {
    const created = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: adminToken }, payload: { programId, sessionType: 'Regular', title: 'Workshop', date, startTime: '17:00', endTime: '18:00', description: null } });
    expect(created.statusCode).toBe(201);
    sessionId = created.json().id;
    return created.json();
  }

  it('serves scheduling choices with only read:sessions', async () => {
    const get = async (permissions: string[]) => app.inject({
      method: 'GET', url: '/api/sessions/reference-data', cookies: { session: await createTestSession(adminId, permissions) },
    });

    expect((await get(['write:sessions', 'read:programs'])).statusCode).toBe(403);
    const response = await get(['read:sessions']);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      programs: expect.arrayContaining([expect.objectContaining({
        id: programId, minAge: null, maxAge: null, defaultDayOfWeek: null, enrollmentRequired: false, nextSessionDate: null,
      })]),
      sessionTypes: expect.any(Array),
      statuses: expect.any(Array),
    });
  });

  it('creates with POST, updates with PUT, and rejects incomplete, unknown, or body-addressed edits', async () => {
    const created = await createSession();
    const editPayload = { programId, sessionType: 'Regular', title: 'Edited workshop', date, startTime: '17:00', endTime: '18:00', description: null };

    const edited = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: adminToken }, payload: editPayload });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toEqual({ ...created, title: 'Edited workshop' });

    const incomplete = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: adminToken }, payload: { date } });
    expect(incomplete.statusCode).toBe(400);

    const invalidTime = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: adminToken }, payload: { ...editPayload, startTime: '19:00' } });
    expect(invalidTime.statusCode).toBe(400);

    const unknown = await app.inject({ method: 'PUT', url: `/api/sessions/${randomUUID()}`, cookies: { session: adminToken }, payload: editPayload });
    expect(unknown.statusCode).toBe(404);

    const bodyAddressed = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: adminToken }, payload: { id: sessionId, title: 'Old edit shape' } });
    expect(bodyAddressed.statusCode).toBe(400);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}`, cookies: { session: adminToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect(await sql`SELECT id FROM program_sessions WHERE id = ${sessionId}`).toEqual([]);
  });

  it('pages the session table and lists calendar sessions within the requested dates', async () => {
    const created = await createSession();
    const cookies = { session: adminToken };

    const table = await app.inject({ method: 'GET', url: '/api/sessions', cookies, query: { programIds: programId } });
    expect(table.statusCode).toBe(200);
    expect(table.json()).toEqual({ rows: [expect.objectContaining({ id: created.id })], nextCursor: null });

    const calendar = await app.inject({ method: 'GET', url: '/api/sessions/calendar', cookies, query: { programIds: programId, start: date, end: date } });
    expect(calendar.statusCode).toBe(200);
    expect(calendar.json()).toEqual([expect.objectContaining({ id: created.id })]);

    const outside = await app.inject({ method: 'GET', url: '/api/sessions/calendar', cookies, query: { programIds: programId, start: '2000-01-01', end: '2000-01-31' } });
    expect(outside.statusCode).toBe(200);
    expect(outside.json()).toEqual([]);
  });

  it('adds, changes, and removes attendance records', async () => {
    await createSession();
    const save = (records: { youthId: string; status: 'present'; notes?: string }[]) => app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, cookies: { session: adminToken }, payload: { records } });
    const stored = () => sql`SELECT youth_id, status, notes FROM attendance_records WHERE session_id = ${sessionId}`;

    expect((await save([{ youthId, status: 'present' }])).statusCode).toBe(204);
    expect(await stored()).toEqual([{ youthId, status: 'present', notes: null }]);
    expect((await save([{ youthId, status: 'present', notes: 'Stayed late' }])).statusCode).toBe(204);
    expect(await stored()).toEqual([{ youthId, status: 'present', notes: 'Stayed late' }]);
    expect((await save([])).statusCode).toBe(204);
    expect(await stored()).toEqual([]);
  });

  it('creates an attachment, changes its metadata and youth, and deletes it with its youth links', async () => {
    await createSession();
    const upload = new FormData();
    upload.append('title', 'Worksheet');
    upload.append('file', new Blob([Buffer.from('notes')], { type: 'text/plain' }), 'worksheet.txt');
    const created = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/attachments`, cookies: { session: adminToken }, payload: upload });
    expect(created.statusCode).toBe(201);
    await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, cookies: { session: adminToken }, payload: { records: [{ youthId, status: 'present' }] } });

    const updated = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, cookies: { session: adminToken }, payload: { title: 'Updated worksheet', description: null, youthIds: [youthId] } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual(expect.objectContaining({ title: 'Updated worksheet', youth: [expect.objectContaining({ youthId })] }));

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, cookies: { session: adminToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect(await sql`SELECT id FROM session_attachments WHERE id = ${created.json().id}`).toEqual([]);
    expect(await sql`SELECT youth_id FROM session_attachment_has_youth WHERE attachment_id = ${created.json().id}`).toEqual([]);
  });

  it('creates a note, updates its content, links and unlinks a youth, and deletes it', async () => {
    await createSession();
    const rejected = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/notes`, cookies: { session: adminToken }, payload: { category: 'general', details: 'Before attendance', youthIds: [youthId] } });
    expect(rejected.statusCode).toBe(409);

    await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, cookies: { session: adminToken }, payload: { records: [{ youthId, status: 'present' }] } });
    const created = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/notes`, cookies: { session: adminToken }, payload: { category: 'general', details: 'Initial note', youthIds: [] } });
    expect(created.statusCode).toBe(201);

    const updated = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: adminToken }, payload: { category: 'achievement', details: 'Updated note', youthIds: [youthId] } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual(expect.objectContaining({
      id: created.json().id,
      category: 'achievement',
      details: 'Updated note',
      youth: [expect.objectContaining({ youthId })],
    }));

    const unlinked = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: adminToken }, payload: { category: 'achievement', details: 'Updated note', youthIds: [] } });
    expect(unlinked.statusCode).toBe(200);
    const listed = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/notes`, cookies: { session: adminToken } });
    expect(listed.json()).toEqual([expect.objectContaining({ id: created.json().id, youth: [] })]);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: adminToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect((await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/notes`, cookies: { session: adminToken } })).json()).toEqual([]);
  });
});
