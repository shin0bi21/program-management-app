import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

/** Reads audit rows for one table and record in save order. @example auditRows('session_attachments', id) */
function auditRows(tableName: string, recordId: string) {
  return sql<{ action: string; oldData: Record<string, unknown> | null; newData: Record<string, unknown> | null }[]>`
    SELECT action, old_data, new_data
    FROM audit_log
    WHERE table_name = ${tableName} AND record_id = ${recordId}
    ORDER BY created_at
  `;
}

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
    adminToken = generateToken(adminId, 'admin');
    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, enrollment_required) VALUES (${`Session saves ${randomUUID()}`}, false) RETURNING id
    `;
    programId = program.id;
    const [dates] = await sql<{ startsOn: string; endsOn: string; date: string }[]>`
      SELECT (CURRENT_DATE - 30)::text AS starts_on, (CURRENT_DATE + 30)::text AS ends_on, (CURRENT_DATE - 1)::text AS date
    `;
    date = dates.date;
    ({ cycleId } = await seedTestProgramCycle({ programId, startsOn: dates.startsOn, endsOn: dates.endsOn }));
  });

  afterEach(async () => {
    await sql`DELETE FROM attendance_records WHERE youth_id = ${youthId}`;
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
    const created = await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${adminToken}` }, payload: { programId, sessionType: 'Regular', title: 'Workshop', date, startTime: '17:00', endTime: '18:00' } });
    expect(created.statusCode).toBe(201);
    sessionId = created.json().id;
    return created.json();
  }

  it('creates with POST, edits with PATCH, and rejects unknown or body-addressed edits', async () => {
    const created = await createSession();

    const edited = await app.inject({ method: 'PATCH', url: `/api/sessions/${sessionId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Edited workshop' } });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toEqual({ ...created, title: 'Edited workshop' });

    const unknown = await app.inject({ method: 'PATCH', url: `/api/sessions/${randomUUID()}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Missing' } });
    expect(unknown.statusCode).toBe(404);

    const bodyAddressed = await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${adminToken}` }, payload: { id: sessionId, title: 'Old edit shape' } });
    expect(bodyAddressed.statusCode).toBe(400);
  });

  it('audits each added, changed, and removed attendance record', async () => {
    await createSession();
    const save = (records: { youthId: string; status: 'present'; notes?: string }[]) => app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records } });

    expect((await save([{ youthId, status: 'present' }])).statusCode).toBe(200);
    const [record] = await sql<{ id: string }[]>`SELECT id FROM attendance_records WHERE session_id = ${sessionId}`;
    expect((await save([{ youthId, status: 'present', notes: 'Stayed late' }])).statusCode).toBe(200);
    expect((await save([{ youthId, status: 'present', notes: 'Stayed late' }])).statusCode).toBe(200);
    expect((await save([])).statusCode).toBe(200);

    const saved = { id: record.id, youthId, status: 'present' };
    expect(await auditRows('attendance_records', record.id)).toEqual([
      { action: 'INSERT', oldData: null, newData: { ...saved, notes: null } },
      { action: 'UPDATE', oldData: { ...saved, notes: null }, newData: { ...saved, notes: 'Stayed late' } },
      { action: 'DELETE', oldData: { ...saved, notes: 'Stayed late' }, newData: null },
    ]);
  });

  it('audits attachment creation, metadata and youth changes, and deletion as canonical rows', async () => {
    await createSession();
    const upload = new FormData();
    upload.append('title', 'Worksheet');
    upload.append('file', new Blob([Buffer.from('notes')], { type: 'text/plain' }), 'worksheet.txt');
    const created = await app.inject({ method: 'POST', url: `/api/sessions/${sessionId}/attachments`, headers: { authorization: `Bearer ${adminToken}` }, payload: upload });
    expect(created.statusCode).toBe(201);
    await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records: [{ youthId, status: 'present' }] } });

    const updated = await app.inject({ method: 'PUT', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Updated worksheet', description: null, youthIds: [youthId] } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().youth).toEqual([expect.objectContaining({ youthId })]);

    const removed = await app.inject({ method: 'DELETE', url: `/api/sessions/${sessionId}/attachments/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
    expect(removed.statusCode).toBeLessThan(300);

    const serialized = (row: unknown) => JSON.parse(JSON.stringify(row));
    expect(await auditRows('session_attachments', created.json().id)).toEqual([
      { action: 'INSERT', oldData: null, newData: serialized(created.json()) },
      { action: 'UPDATE', oldData: serialized(created.json()), newData: serialized(updated.json()) },
      { action: 'DELETE', oldData: serialized(updated.json()), newData: null },
    ]);
  });
});
