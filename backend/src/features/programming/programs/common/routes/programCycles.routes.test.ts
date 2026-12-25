import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { generateToken } from '../../../../../common/test/fixtures/authFixtures.ts';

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
    if (!program) throw new Error('Failed to seed program');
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
    const [firstCycle, secondCycle] = cycleIds;
    if (!firstCycle || !secondCycle) throw new Error('Expected two seeded cycles');
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01' WHERE id = ${firstCycle}`;
    await setCycles(cycleIds);

    const response = await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${staffToken}` }, query: { programId } });

    expect(response.statusCode).toBe(200);
    expect(response.json().map((pair: { cycleId: string }) => pair.cycleId)).toEqual([secondCycle, firstCycle]);
  });

  it('removes an assignment while preserving sessions and logged hours', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    await setCycles([firstCycle]);
    const [session] = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, title, date, start_time, end_time)
      VALUES (${programId}, 'Delete behavior', '2026-06-01', '10:00:00', '11:00:00')
      RETURNING id
    `;

    await sql`
      INSERT INTO program_has_categories (program_id, category_id)
      VALUES (${programId}, 'planning_prep')
      ON CONFLICT DO NOTHING
    `;
    const [hours] = await sql<{ id: string }[]>`
      INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
      VALUES (${staffId}, ${programId}, 'planning_prep', '2026-06-01', 1, 'Assignment history')
      RETURNING id
    `;
    if (!session || !hours) throw new Error('Failed to seed session/hours');

    expect((await setCycles([])).statusCode).toBe(200);
    expect(await sql`SELECT id FROM program_sessions WHERE id = ${session.id}`).toHaveLength(1);
    expect(await sql`SELECT id FROM time_entries WHERE id = ${hours.id}`).toHaveLength(1);
  });

  it('requires write:programs for assignment management while staff retain enrollment and session capabilities', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    const created = await setCycles([firstCycle]);
    expect(created.statusCode).toBe(200);
    const pair = { programId, cycleId: firstCycle };

    expect((await setCycles([], staffToken)).statusCode).toBe(403);

    const enrollmentOnly = generateToken(staffId, 'staff', undefined, ['write:enrollments']);
    const enrolled = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${firstCycle}/roster`, headers: { authorization: `Bearer ${enrollmentOnly}` }, payload: { youthIds: [youthId] } });
    expect(enrolled.statusCode).toBe(200);
    const denied = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${firstCycle}/roster`, headers: { authorization: `Bearer ${generateToken(adminId, 'admin', undefined, ['write:programs'])}` }, payload: { youthIds: [youthId] } });
    expect(denied.statusCode).toBe(403);

    const readable = await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${generateToken(staffId, 'staff', undefined, ['read:programs'])}` } });
    expect(readable.statusCode).toBe(200);
    expect(readable.json()).toEqual(expect.arrayContaining([expect.objectContaining(pair)]));
    expect((await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${enrollmentOnly}` } })).statusCode).toBe(403);
  });

  it('allows project managers to discover and manage unassigned programs, rosters and sessions', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    const scopedPrograms = await app.inject({ method: 'GET', url: '/api/programs/list?scope=assigned', headers: { authorization: `Bearer ${managerToken}` } });
    expect(scopedPrograms.statusCode).toBe(200);
    expect(scopedPrograms.json().rows).toEqual(expect.arrayContaining([expect.objectContaining({ id: programId })]));

    expect((await app.inject({ method: 'PUT', url: `/api/programs/${programId}`, headers: { authorization: `Bearer ${managerToken}` }, payload: { title: 'Manager edited program', categoryIds: ['session', 'planning_prep'] } })).statusCode).toBe(200);
    expect((await setCycles([firstCycle], managerToken)).statusCode).toBe(200);

    const enrolled = await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${firstCycle}/roster`, headers: { authorization: `Bearer ${managerToken}` }, payload: { youthIds: [youthId] } });
    expect(enrolled.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/programs/${programId}/cycles/${firstCycle}/roster`, headers: { authorization: `Bearer ${managerToken}` } })).statusCode).toBe(200);

    const session = await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${managerToken}` }, payload: {
        programId, sessionType: 'Regular', title: 'Manager session',
        date: '2026-10-01', startTime: '17:00', endTime: '19:30',
      } });
    expect(session.statusCode).toBe(201);
    expect((await app.inject({ method: 'DELETE', url: `/api/sessions/${session.json().id}`, headers: { authorization: `Bearer ${managerToken}` } })).statusCode).toBe(204);

    expect((await app.inject({ method: 'PUT', url: `/api/programs/${programId}/cycles/${firstCycle}/roster`, headers: { authorization: `Bearer ${managerToken}` }, payload: { youthIds: [] } })).statusCode).toBe(200);
  });

  it('keeps programming route permissions authoritative for project managers', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    const reader = generateToken(managerId, 'project_manager', undefined, ['read:programs']);

    expect((await setCycles([firstCycle], reader)).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/sessions', headers: { authorization: `Bearer ${reader}` }, payload: {} })).statusCode).toBe(403);
  });

  it('requires program read permission for side-loaded program-cycle projections on assignment saves', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    const writer = generateToken(adminId, 'admin', undefined, ['write:programs']);
    const readerWriter = generateToken(adminId, 'admin', undefined, ['write:programs', 'read:programs']);

    const assigned = await setCycles([firstCycle], writer);
    expect(assigned.statusCode).toBe(200);
    expect(await sql`SELECT program_id FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${firstCycle}`).toHaveLength(1);
    expect(assigned.json().updatedProgramCycles).toEqual([]);
    expect((await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${writer}` } })).statusCode).toBe(403);

    const readableAssignment = await setCycles(cycleIds, readerWriter);
    expect(readableAssignment.statusCode).toBe(200);
    expect(readableAssignment.json().updatedProgramCycles).toHaveLength(2);
  });

  it('replaces the checked set and preserves existing pairs and unrelated program fields', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    expect((await setCycles([firstCycle])).statusCode).toBe(200);
    const pair = { programId, cycleId: firstCycle };
    await sql`UPDATE programs SET description = 'Unrelated edit' WHERE id = ${programId}`;

    const response = await setCycles(cycleIds);
    expect(response.statusCode).toBe(200);
    expect(response.json().updatedProgramCycles).toEqual(expect.arrayContaining([expect.objectContaining(pair)]));
    expect(await sql`SELECT cycle_id FROM program_cycle_assignments WHERE program_id = ${programId}`).toHaveLength(cycleIds.length);
    expect(await sql`SELECT program_id FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${firstCycle}`).toHaveLength(1);
    expect((await sql`SELECT description FROM programs WHERE id = ${programId}`)[0]?.description).toBe('Unrelated edit');
    expect((await setCycles([])).statusCode).toBe(200);
    expect(await sql`SELECT program_id FROM program_cycle_assignments WHERE program_id = ${programId}`).toHaveLength(0);
  });

  it('rejects duplicate and malformed cycle IDs', async () => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    expect((await setCycles([firstCycle, firstCycle])).statusCode).toBe(400);
    expect((await setCycles(['invalid'])).statusCode).toBe(400);
  });

  it.each(['enrollments', 'withdrawn enrollments'])('rejects removing an assignment with %s', async dependency => {
    const [firstCycle] = cycleIds;
    if (!firstCycle) throw new Error('Expected seeded cycle');
    await setCycles([firstCycle]);
    await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
      VALUES (${programId}, ${firstCycle}, ${youthId}, '2026-10-01', ${dependency === 'withdrawn enrollments' ? '2026-10-02' : null})`;

    expect((await setCycles([])).statusCode).toBe(409);
  });

  it('serializes concurrent checklist replacements into one complete set', async () => {
    const [firstCycle, secondCycle] = cycleIds;
    if (!firstCycle || !secondCycle) throw new Error('Expected two seeded cycles');
    const results = await Promise.all([setCycles([firstCycle]), setCycles([secondCycle])]);
    expect(results.map(result => result.statusCode)).toEqual([200, 200]);
    const rows = await sql`SELECT cycle_id FROM program_cycle_assignments WHERE program_id = ${programId}`;
    expect(rows).toHaveLength(1);
    expect(cycleIds).toContain(rows[0]?.cycleId);
  });
});
