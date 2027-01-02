import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import type { SetSessionAttendanceInput } from '../../attendance/contracts/sessionAttendance.schemas.ts';
import { buildApp } from '../../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Session saves', () => {
  let staffId: string;
  let staffToken: string;
  let unassignedId: string;
  let youthId: string;
  let programId: string;
  let cycleId: string;
  let sessionId: string;
  let date: string;

  beforeAll(async () => {
    staffId = (await seedTestUser({ role: 'staff' })).userId;
    staffToken = await createTestSession(staffId);
    unassignedId = (await seedTestUser({ role: 'staff' })).userId;
    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, enrollment_required) VALUES (${`Session saves ${randomUUID()}`}, false) RETURNING id
    `;
    if (!program) throw new Error('Expected seeded program');
    programId = program.id;
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${programId})`;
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
    await sql`DELETE FROM user_program_assignments WHERE user_id = ${staffId}`;
    await deleteTestProgramCycle(programId, cycleId);
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(youthId);
    await deleteTestUser(staffId);
    await deleteTestUser(unassignedId);
  });

  /** Creates a session through the API. @example await createSession() */
  async function createSession() {
    const created = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: staffToken }, payload: { programId, sessionType: 'Regular', title: 'Workshop', date, startTime: '17:00', endTime: '18:00', description: null } });
    expect(created.statusCode).toBe(201);
    sessionId = created.json().id;
    return created.json();
  }

  /** Replaces the session's attendance. @example await saveAttendance([{ youthId, status: 'present' }]) */
  function saveAttendance(records: SetSessionAttendanceInput['records']) {
    return app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, cookies: { session: staffToken }, payload: { records } });
  }

  /** Reads the session's roster. @example await loadRoster() // youth with their saved attendance */
  async function loadRoster() {
    const response = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/roster`, cookies: { session: staffToken } });
    expect(response.statusCode).toBe(200);
    return response.json();
  }

  it('serves scheduling choices', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/sessions/reference-data', cookies: { session: staffToken } });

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

    const edited = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: staffToken }, payload: editPayload });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toEqual({ ...created, title: 'Edited workshop' });

    const incomplete = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: staffToken }, payload: { date } });
    expect(incomplete.statusCode).toBe(400);

    const invalidTime = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}`, cookies: { session: staffToken }, payload: { ...editPayload, startTime: '19:00' } });
    expect(invalidTime.statusCode).toBe(400);

    const unknown = await app.inject({ method: 'PUT', url: `/api/sessions/${randomUUID()}`, cookies: { session: staffToken }, payload: editPayload });
    expect(unknown.statusCode).toBe(404);

    const bodyAddressed = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: staffToken }, payload: { id: sessionId, title: 'Old edit shape' } });
    expect(bodyAddressed.statusCode).toBe(400);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}`, cookies: { session: staffToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect(await sql`SELECT id FROM program_sessions WHERE id = ${sessionId}`).toEqual([]);
  });

  it('hides the session from staff outside its program on every route', async () => {
    const created = await createSession();
    const cookies = { session: await createTestSession(unassignedId) };
    const url = `/api/sessions/${sessionId}`;
    const edit = { programId, sessionType: 'Regular', title: 'Taken over', date, startTime: '17:00', endTime: '18:00', description: null };
    const note = { category: 'general', details: 'Outside note', youthIds: [] };
    const attachment = { title: 'Outside file', description: null, youthIds: [] };
    const upload = new FormData();
    upload.append('title', attachment.title);
    upload.append('file', new Blob(['notes'], { type: 'text/plain' }), 'outside.txt');
    const requests = [
      { method: 'PUT', url, payload: edit },
      { method: 'DELETE', url },
      { method: 'GET', url: `${url}/roster` },
      { method: 'PUT', url: `${url}/attendance`, payload: { records: [] } },
      { method: 'GET', url: `${url}/notes` },
      { method: 'POST', url: `${url}/notes`, payload: note },
      { method: 'PUT', url: `${url}/notes/${randomUUID()}`, payload: note },
      { method: 'DELETE', url: `${url}/notes/${randomUUID()}` },
      { method: 'GET', url: `${url}/attachments` },
      { method: 'POST', url: `${url}/attachments`, payload: upload },
      { method: 'GET', url: `${url}/attachments/${randomUUID()}/file` },
      { method: 'PUT', url: `${url}/attachments/${randomUUID()}`, payload: attachment },
      { method: 'DELETE', url: `${url}/attachments/${randomUUID()}` },
    ] as const;

    for (const request of requests) {
      const response = await app.inject({ ...request, cookies });
      expect(response.statusCode, `${request.method} ${request.url}`).toBe(404);
      expect(response.json().error).toBe('Session not found');
    }
    const table = await app.inject({ method: 'GET', url: '/api/sessions', cookies });
    expect(table.json().rows).toEqual([]);
    const own = await app.inject({ method: 'GET', url: '/api/sessions', cookies: { session: staffToken } });
    expect(own.json().rows).toEqual([created]);
  });

  it('pages the session table and lists calendar sessions within the requested dates', async () => {
    const created = await createSession();
    const cookies = { session: staffToken };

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

  it('adds, changes, and removes check-ins for an open session', async () => {
    await createSession();

    expect((await saveAttendance([{ youthId, status: 'late' }])).statusCode).toBe(409);
    expect((await saveAttendance([{ youthId, status: 'present' }])).statusCode).toBe(204);
    expect(await loadRoster()).toEqual([expect.objectContaining({ youthId, status: 'present', notes: null })]);
    expect((await saveAttendance([{ youthId, status: 'present', notes: 'Stayed late' }])).statusCode).toBe(204);
    expect(await loadRoster()).toEqual([expect.objectContaining({ youthId, status: 'present', notes: 'Stayed late' })]);
    expect((await saveAttendance([])).statusCode).toBe(204);
    expect(await loadRoster()).toEqual([]);
  });

  it('records attendance only for enrolled youth when the program requires enrollment', async () => {
    await createSession();
    await sql`UPDATE programs SET enrollment_required = TRUE WHERE id = ${programId}`;

    try {
      expect(await loadRoster()).toEqual([]);
      expect((await saveAttendance([{ youthId, status: 'late' }])).statusCode).toBe(409);

      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES (${programId}, ${cycleId}, ${youthId}, ${date})
      `;
      expect(await loadRoster()).toEqual([expect.objectContaining({ youthId, status: null })]);
      expect((await saveAttendance([{ youthId, status: 'late' }])).statusCode).toBe(204);
      expect(await loadRoster()).toEqual([expect.objectContaining({ youthId, status: 'late' })]);
    } finally {
      await sql`DELETE FROM attendance_records WHERE youth_id = ${youthId}`;
      await sql`DELETE FROM program_enrollments WHERE program_id = ${programId}`;
      await sql`UPDATE programs SET enrollment_required = FALSE WHERE id = ${programId}`;
    }
  });

  it('creates an attachment, serves its file, changes its metadata and youth, and deletes it with its youth links', async () => {
    await createSession();
    const upload = new FormData();
    upload.append('title', 'Worksheet');
    upload.append('file', new Blob([Buffer.from('notes')], { type: 'text/plain' }), 'worksheet.txt');
    const created = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/attachments`, cookies: { session: staffToken }, payload: upload });
    expect(created.statusCode).toBe(201);
    const file = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/attachments/${created.json().id}/file`, cookies: { session: staffToken } });
    expect(file.statusCode).toBe(200);
    expect(file.body).toBe('notes');
    await saveAttendance([{ youthId, status: 'present' }]);

    const updated = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, cookies: { session: staffToken }, payload: { title: 'Updated worksheet', description: null, youthIds: [youthId] } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual(expect.objectContaining({ title: 'Updated worksheet', youth: [expect.objectContaining({ youthId })] }));
    const listed = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/attachments`, cookies: { session: staffToken } });
    expect(listed.json()).toEqual([updated.json()]);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, cookies: { session: staffToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect(await sql`SELECT id FROM session_attachments WHERE id = ${created.json().id}`).toEqual([]);
    expect(await sql`SELECT youth_id FROM session_attachment_has_youth WHERE attachment_id = ${created.json().id}`).toEqual([]);
  });

  it('creates a note, updates its content, links and unlinks a youth, and deletes it', async () => {
    await createSession();
    const rejected = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/notes`, cookies: { session: staffToken }, payload: { category: 'general', details: 'Before attendance', youthIds: [youthId] } });
    expect(rejected.statusCode).toBe(409);

    await saveAttendance([{ youthId, status: 'present' }]);
    const created = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/notes`, cookies: { session: staffToken }, payload: { category: 'general', details: 'Initial note', youthIds: [] } });
    expect(created.statusCode).toBe(201);

    const updated = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: staffToken }, payload: { category: 'achievement', details: 'Updated note', youthIds: [youthId] } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual(expect.objectContaining({
      id: created.json().id,
      category: 'achievement',
      details: 'Updated note',
      youth: [expect.objectContaining({ youthId })],
    }));

    const unlinked = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: staffToken }, payload: { category: 'achievement', details: 'Updated note', youthIds: [] } });
    expect(unlinked.statusCode).toBe(200);
    const listed = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/notes`, cookies: { session: staffToken } });
    expect(listed.json()).toEqual([expect.objectContaining({ id: created.json().id, youth: [] })]);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}/notes/${created.json().id}`, cookies: { session: staffToken } });
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect((await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}/notes`, cookies: { session: staffToken } })).json()).toEqual([]);
  });
});
