import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Program cycle assignments', () => {
  let adminId: string;
  let staffId: string;
  let managerId: string;
  let managerToken: string;
  let youthId: string;
  let adminToken: string;
  let staffToken: string;
  let programId: string;
  let cycleIds: string[];

  beforeAll(async () => {
    const admin = await seedTestUser({ role: 'admin' });
    const staff = await seedTestUser({ role: 'staff' });
    const youth = await seedTestUser({ role: 'youth' });
    const manager = await seedTestUser({ role: 'project_manager' });
    managerId = manager.userId;
    managerToken = generateToken(managerId, 'project_manager');
    adminId = admin.userId;
    staffId = staff.userId;
    youthId = youth.userId;
    adminToken = generateToken(adminId, 'admin');
    staffToken = generateToken(staffId, 'staff');
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
  });

  beforeEach(async () => {
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Assignment ${crypto.randomUUID()}`}) RETURNING id
    `;
    programId = program.id;
    const cycles = await sql<{ id: string }[]>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES (${`Assignment A ${crypto.randomUUID()}`}, '2026-01-01', '2026-12-31'),
        (${`Assignment B ${crypto.randomUUID()}`}, '2026-01-01', '2026-12-31')
      RETURNING id
    `;
    cycleIds = cycles.map(cycle => cycle.id);
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${programId})`;
  });

  afterEach(async () => {
    await sql`DELETE FROM time_entries WHERE program_id = ${programId}`;
    await sql`DELETE FROM program_enrollments WHERE program_id = ${programId}`;
    await sql`DELETE FROM program_sessions WHERE program_id = ${programId}`;
    await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${programId}`;
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await sql`DELETE FROM program_cycle_assignments WHERE cycle_id = ANY(${sql.array(cycleIds)}::uuid[])`;
    await sql`DELETE FROM program_cycles WHERE id = ANY(${sql.array(cycleIds)}::uuid[])`;
  });

  afterAll(async () => {
    await deleteTestUser(youthId);
    await deleteTestUser(staffId);
    await deleteTestUser(adminId);
    await deleteTestUser(managerId);
  });

  const setCycles = (ids: string[], token = adminToken) => app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles`, headers: { authorization: `Bearer ${token}` }, payload: { cycleIds: ids } });

  it('keeps the program cycle lookup ordered by newest cycle first', async () => {
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01' WHERE id = ${cycleIds[0]}`;
    await setCycles(cycleIds);

    const response = await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${staffToken}` }, query: { programId } });

    expect(response.statusCode).toBe(200);
    expect(response.json().map((pair: { cycleId: string }) => pair.cycleId)).toEqual([cycleIds[1], cycleIds[0]]);
  });

  it('preserves session cascading when an assignment is deleted directly in the database', async () => {
    await setCycles([cycleIds[0]]);
    const [session] = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, cycle_id, title, date, start_time, end_time)
      VALUES (${programId}, ${cycleIds[0]}, 'Delete behavior', '2026-06-01', '10:00:00', '11:00:00')
      RETURNING id
    `;

    await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${cycleIds[0]}`;

    const sessions = await sql`SELECT id FROM program_sessions WHERE id = ${session.id}`;
    expect(sessions).toHaveLength(0);
  });

  it('requires write:programs for assignment management while staff retain enrollment and session capabilities', async () => {
    const created = await setCycles([cycleIds[0]]);
    expect(created.statusCode).toBe(200);
    const pair = { programId, cycleId: cycleIds[0] };

    expect((await setCycles([], staffToken)).statusCode).toBe(403);

    const enrollmentOnly = generateToken(staffId, 'staff', undefined, ['write:enrollments']);
    const enrolled = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${cycleIds[0]}/roster`, headers: { authorization: `Bearer ${enrollmentOnly}` }, payload: { youthIds: [youthId] } });
    expect(enrolled.statusCode).toBe(200);
    const denied = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${cycleIds[0]}/roster`, headers: { authorization: `Bearer ${generateToken(adminId, 'admin', undefined, ['write:programs'])}` }, payload: { youthIds: [youthId] } });
    expect(denied.statusCode).toBe(403);

    const readable = await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${generateToken(staffId, 'staff', undefined, ['read:programs'])}` } });
    expect(readable.statusCode).toBe(200);
    expect(readable.json()).toEqual(expect.arrayContaining([expect.objectContaining(pair)]));
    expect((await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${enrollmentOnly}` } })).statusCode).toBe(403);
  });

  it('allows project managers to discover and manage unassigned programs, rosters and sessions', async () => {
    const scopedPrograms = await app.inject({ method: 'GET', url: '/api/programs/list?scope=assigned', headers: { authorization: `Bearer ${managerToken}` } });
    expect(scopedPrograms.statusCode).toBe(200);
    expect(scopedPrograms.json().rows).toEqual(expect.arrayContaining([expect.objectContaining({ id: programId })]));

    expect((await app.inject({ method: 'PUT', url: `/api/programs/${programId}`, headers: { authorization: `Bearer ${managerToken}` }, payload: { title: 'Manager edited program' } })).statusCode).toBe(200);
    expect((await setCycles([cycleIds[0]], managerToken)).statusCode).toBe(200);

    const enrolled = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${cycleIds[0]}/roster`, headers: { authorization: `Bearer ${managerToken}` }, payload: { youthIds: [youthId] } });
    expect(enrolled.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/programs/${programId}/cycles/${cycleIds[0]}/roster`, headers: { authorization: `Bearer ${managerToken}` } })).statusCode).toBe(200);

    const session = await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${managerToken}` }, payload: {
        programId, sessionType: 'Regular', title: 'Manager session',
        date: '2026-10-01', startTime: '17:00', endTime: '19:30',
      } });
    expect(session.statusCode).toBe(201);
    expect((await app.inject({ method: 'DELETE', url: `/api/sessions/${session.json().id}`, headers: { authorization: `Bearer ${managerToken}` } })).statusCode).toBe(200);

    expect((await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${cycleIds[0]}/roster`, headers: { authorization: `Bearer ${managerToken}` }, payload: { youthIds: [] } })).statusCode).toBe(200);
  });

  it('keeps programming route permissions authoritative for project managers', async () => {
    const reader = generateToken(managerId, 'project_manager', undefined, ['read:programs']);

    expect((await setCycles([cycleIds[0]], reader)).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${reader}` }, payload: {} })).statusCode).toBe(403);
  });

  it('requires program read permission for side-loaded program-cycle projections on assignment saves', async () => {
    const writer = generateToken(adminId, 'admin', undefined, ['write:programs']);
    const readerWriter = generateToken(adminId, 'admin', undefined, ['write:programs', 'read:programs']);

    const assigned = await setCycles([cycleIds[0]], writer);
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().createdProgramCycles).toHaveLength(1);
    expect(assigned.json().updatedProgramCycles).toEqual([]);
    expect((await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${writer}` } })).statusCode).toBe(403);

    const readableAssignment = await setCycles(cycleIds, readerWriter);
    expect(readableAssignment.statusCode).toBe(200);
    expect(readableAssignment.json().updatedProgramCycles).toHaveLength(2);
  });

  it('replaces the checked set atomically, preserves existing pairs and unrelated program fields', async () => {
    expect((await setCycles([cycleIds[0]])).statusCode).toBe(200);
    const pair = { programId, cycleId: cycleIds[0] };
    await sql`UPDATE programs SET description = 'Unrelated edit' WHERE id = ${programId}`;

    const response = await setCycles(cycleIds);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expect.objectContaining({ programId, cycleIds: [...cycleIds].sort() }));
    expect(response.json().updatedProgramCycles).toEqual(expect.arrayContaining([expect.objectContaining(pair)]));
    expect(response.json().createdProgramCycles).toHaveLength(1);
    expect(await sql`SELECT program_id FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${cycleIds[0]}`).toHaveLength(1);
    expect((await sql`SELECT description FROM programs WHERE id = ${programId}`)[0].description).toBe('Unrelated edit');
    expect((await setCycles([])).statusCode).toBe(200);
    expect(await sql`SELECT program_id FROM program_cycle_assignments WHERE program_id = ${programId}`).toHaveLength(0);

    const audits = await sql<{
      recordId: string;
      action: string;
      oldData: { id: string; programId: string; cycleId: string } | null;
      newData: { id: string; programId: string; cycleId: string } | null;
    }[]>`
      SELECT record_id, action, old_data, new_data
      FROM audit_log
      WHERE table_name = 'program_cycle_assignments'
        AND COALESCE(new_data->>'programId', old_data->>'programId') = ${programId}
    `;
    const pairs = cycleIds.map(cycleId => ({ id: expect.any(String), programId, cycleId }));
    expect(audits).toHaveLength(4);
    expect(audits).toEqual(expect.arrayContaining([
      ...pairs.map(pair => ({ recordId: expect.any(String), action: 'INSERT', oldData: null, newData: pair })),
      ...pairs.map(pair => ({ recordId: expect.any(String), action: 'DELETE', oldData: pair, newData: null })),
    ]));
    for (const entry of audits) {
      expect(entry.recordId).not.toBe(programId);
      expect(entry.recordId).toBe(entry.action === 'INSERT' ? entry.newData?.id : entry.oldData?.id);
    }
  });

  it('validates all IDs before changing the set', async () => {
    await setCycles([cycleIds[0]]);
    expect((await setCycles([cycleIds[1], crypto.randomUUID()])).statusCode).toBe(404);
    expect((await setCycles([cycleIds[0], cycleIds[0]])).statusCode).toBe(400);
    expect((await setCycles(['invalid'])).statusCode).toBe(400);
    const rows = await sql`SELECT cycle_id FROM program_cycle_assignments WHERE program_id = ${programId}`;
    expect(rows).toEqual([expect.objectContaining({ cycleId: cycleIds[0] })]);
  });

  it.each(['sessions', 'enrollments', 'withdrawn enrollments', 'hours'])('preserves %s and rolls back the entire replacement', async dependency => {
    await setCycles([cycleIds[0]]);
    if (dependency === 'sessions') {
      await sql`INSERT INTO program_sessions (program_id, cycle_id, title, date, start_time, end_time)
        VALUES (${programId}, ${cycleIds[0]}, 'History', '2026-10-01', '13:00:00', '15:00:00')`;
    } else if (dependency === 'hours') {
      await sql`INSERT INTO time_entries (staff_id, program_id, cycle_id, category, date, hours, note)
        VALUES (${staffId}, ${programId}, ${cycleIds[0]}, 'planning_prep', '2026-10-01', 1, 'Assignment history')`;
    } else {
      await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
        VALUES (${programId}, ${cycleIds[0]}, ${youthId}, '2026-10-01', ${dependency === 'withdrawn enrollments' ? '2026-10-02' : null})`;
    }

    expect((await setCycles([cycleIds[1]])).statusCode).toBe(409);
    expect(await sql`SELECT program_id, cycle_id FROM program_cycle_assignments WHERE program_id = ${programId}`)
      .toEqual([expect.objectContaining({ programId, cycleId: cycleIds[0] })]);
  });

  it('serializes concurrent checklist replacements into one complete set', async () => {
    const results = await Promise.all([setCycles([cycleIds[0]]), setCycles([cycleIds[1]])]);
    expect(results.map(result => result.statusCode)).toEqual([200, 200]);
    const rows = await sql`SELECT cycle_id FROM program_cycle_assignments WHERE program_id = ${programId}`;
    expect(rows).toHaveLength(1);
    expect(cycleIds).toContain(rows[0].cycleId);
  });
});
