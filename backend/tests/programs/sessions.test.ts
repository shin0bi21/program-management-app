import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { createApp } from '../shared/app';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../shared/db';
import { generateToken } from '../shared/tokenHelpers';

const app = createApp();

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
    const created = await request(app).post('/api/sessions').set('Authorization', `Bearer ${adminToken}`)
      .send({ programId, sessionType: 'Regular', title: 'Workshop', date, startTime: '17:00', endTime: '18:00' });
    expect(created.status).toBe(201);
    sessionId = created.body.id;
    return created.body;
  }

  it('creates with POST, edits with PATCH, and rejects unknown or body-addressed edits', async () => {
    const created = await createSession();

    const edited = await request(app).patch(`/api/sessions/${sessionId}`).set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Edited workshop' });
    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({ ...created, title: 'Edited workshop' });

    const unknown = await request(app).patch(`/api/sessions/${randomUUID()}`).set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Missing' });
    expect(unknown.status).toBe(404);

    const bodyAddressed = await request(app).post('/api/sessions').set('Authorization', `Bearer ${adminToken}`)
      .send({ id: sessionId, title: 'Old edit shape' });
    expect(bodyAddressed.status).toBe(400);
  });

  it('audits each added, changed, and removed attendance record', async () => {
    await createSession();
    const save = (records: { youthId: string; status: 'present'; notes?: string }[]) => request(app)
      .put(`/api/sessions/${sessionId}/attendance`).set('Authorization', `Bearer ${adminToken}`).send({ records });

    expect((await save([{ youthId, status: 'present' }])).status).toBe(200);
    const [record] = await sql<{ id: string }[]>`SELECT id FROM attendance_records WHERE session_id = ${sessionId}`;
    expect((await save([{ youthId, status: 'present', notes: 'Stayed late' }])).status).toBe(200);
    expect((await save([{ youthId, status: 'present', notes: 'Stayed late' }])).status).toBe(200);
    expect((await save([])).status).toBe(200);

    const saved = { id: record.id, youthId, status: 'present' };
    expect(await auditRows('attendance_records', record.id)).toEqual([
      { action: 'INSERT', oldData: null, newData: { ...saved, notes: null } },
      { action: 'UPDATE', oldData: { ...saved, notes: null }, newData: { ...saved, notes: 'Stayed late' } },
      { action: 'DELETE', oldData: { ...saved, notes: 'Stayed late' }, newData: null },
    ]);
  });

  it('audits attachment creation, metadata and youth changes, and deletion as canonical rows', async () => {
    await createSession();
    const created = await request(app).post(`/api/sessions/${sessionId}/attachments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Worksheet')
      .attach('file', Buffer.from('notes'), { filename: 'worksheet.txt', contentType: 'text/plain' });
    expect(created.status).toBe(201);
    await request(app).put(`/api/sessions/${sessionId}/attendance`).set('Authorization', `Bearer ${adminToken}`)
      .send({ records: [{ youthId, status: 'present' }] });

    const updated = await request(app).put(`/api/sessions/${sessionId}/attachments/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Updated worksheet', description: null, youthIds: [youthId] });
    expect(updated.status).toBe(200);
    expect(updated.body.youth).toEqual([expect.objectContaining({ youthId })]);

    const removed = await request(app).delete(`/api/sessions/${sessionId}/attachments/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removed.status).toBeLessThan(300);

    const serialized = (row: unknown) => JSON.parse(JSON.stringify(row));
    expect(await auditRows('session_attachments', created.body.id)).toEqual([
      { action: 'INSERT', oldData: null, newData: serialized(created.body) },
      { action: 'UPDATE', oldData: serialized(created.body), newData: serialized(updated.body) },
      { action: 'DELETE', oldData: serialized(updated.body), newData: null },
    ]);
  });
});
