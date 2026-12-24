import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProgramCycleKey } from '../contracts/programCycle.schemas.ts';
import type { ProgramRosterYouth } from '../../roster/contracts/programRoster.schemas.ts';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { generateToken } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

/**
 * Checks whether a youth can join one enrollment-based program at a time.
 * Each case creates its own programs and memberships, retaining history until cleanup.
 */
describe('Single enrolled program per youth', () => {
  let adminId: string;
  let token: string;
  let youthIds: string[];
  let pairs: ProgramCycleKey[];

  beforeAll(async () => {
    const admin = await seedTestUser({ role: 'admin' });
    adminId = admin.userId;
    token = generateToken(adminId, 'admin');
  });

  beforeEach(async () => {
    pairs = [];
    youthIds = [];
    for (let index = 0; index < 2; index += 1) {
      const youth = await seedTestUser({ role: 'youth' });
      youthIds.push(youth.userId);
      await sql`INSERT INTO youth_profiles (user_id) VALUES (${youth.userId})`;
      const [program] = await sql<{ id: string }[]>`
        INSERT INTO programs (title)
        VALUES (${`Single program ${crypto.randomUUID()}`})
        RETURNING id
      `;
      const [today] = await sql<{ date: string }[]>`
        SELECT CURRENT_DATE::text AS date
      `;
      if (!program || !today) throw new Error('Failed to seed enrollment test');
      pairs.push(await seedTestProgramCycle({
        programId: program.id,
        startsOn: `${today.date.slice(0, 4)}-01-01`,
        endsOn: `${today.date.slice(0, 4)}-12-31`,
      }));
    }
  });

  afterEach(async () => {
    await sql`DELETE FROM program_enrollments WHERE youth_id = ANY(${sql.array(youthIds)}::uuid[])`;
    const programIds = [...new Set(pairs.map(pair => pair.programId))];
    await sql`DELETE FROM program_cycle_assignments WHERE program_id = ANY(${sql.array(programIds)}::uuid[])`;
    for (const pair of pairs) await deleteTestProgramCycle(pair.programId, pair.cycleId);
    await sql`DELETE FROM programs WHERE id = ANY(${sql.array(programIds)}::uuid[])`;
    for (const youthId of youthIds) await deleteTestUser(youthId);
  });

  afterAll(async () => {
    await deleteTestUser(adminId);
  });

  const fixturePair = (index: number): ProgramCycleKey => {
    const pair = pairs[index];
    if (!pair) throw new Error(`Missing pair fixture ${index}`);
    return pair;
  };
  const fixtureYouth = (index: number): string => {
    const youthId = youthIds[index];
    if (!youthId) throw new Error(`Missing youth fixture ${index}`);
    return youthId;
  };

  /**
   * Saves the selected roster through the public roster command.
   * @param pair - Assigned program and cycle to update.
   * @param selectedYouthIds - Complete roster selection, defaulting to the first test youth.
   * @example enroll(fixturePair(0)) // enrolls the first youth
   */
  const enroll = (pair: ProgramCycleKey, selectedYouthIds = [fixtureYouth(0)]) => app.inject({ method: 'PUT', url: `/api/programs/${pair.programId}/cycles/${pair.cycleId}/roster`, headers: { authorization: `Bearer ${token}` }, payload: { youthIds: selectedYouthIds } });

  it('rejects a conflicting batch and keeps its retained membership available for withdrawal', async () => {
    expect((await enroll(fixturePair(0))).statusCode).toBe(200);

    const roster = await app.inject({ method: 'GET', url: `/api/programs/${fixturePair(1).programId}/cycles/${fixturePair(1).cycleId}/roster`, headers: { authorization: `Bearer ${token}` } });
    expect(roster.statusCode).toBe(200);
    expect(roster.json().map((row: ProgramRosterYouth) => row.id)).not.toContain(fixtureYouth(0));
    expect(roster.json().map((row: ProgramRosterYouth) => row.id)).toContain(fixtureYouth(1));

    const rejected = await enroll(fixturePair(1), youthIds);
    expect(rejected.statusCode).toBe(409);

    const retained = await app.inject({ method: 'GET', url: `/api/programs/${fixturePair(0).programId}/cycles/${fixturePair(0).cycleId}/roster`, headers: { authorization: `Bearer ${token}` } });
    expect(retained.json().map((row: ProgramRosterYouth) => row.id)).toContain(fixtureYouth(0));
    expect((await enroll(fixturePair(0), [])).statusCode).toBe(200);
    expect((await enroll(fixturePair(1))).statusCode).toBe(200);
    expect((await enroll(fixturePair(0))).statusCode).toBe(409);
  });

  it('permits overlapping cycles within the same program and repeated saves', async () => {
    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT starts_on, ends_on FROM program_cycles WHERE id = ${fixturePair(0).cycleId}
    `;
    const secondCycle = await seedTestProgramCycle({ programId: fixturePair(0).programId, ...dates });
    pairs.push(secondCycle);

    expect((await enroll(fixturePair(0))).statusCode).toBe(200);
    expect((await enroll(fixturePair(0))).statusCode).toBe(200);
    expect((await enroll(secondCycle)).statusCode).toBe(200);
  });

  it('preserves nonoverlapping history and treats withdrawal day as exclusive', async () => {
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01', ends_on = '2025-12-31'
      WHERE id = ANY(${sql.array(pairs.map(pair => pair.cycleId))}::uuid[])`;
    await sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
      VALUES (${fixturePair(0).programId}, ${fixturePair(0).cycleId}, ${fixtureYouth(0)}, '2025-01-01', '2025-06-01'),
        (${fixturePair(1).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(0)}, '2025-06-01', NULL)
    `;

    await expect(sql`
      UPDATE program_enrollments SET withdrawn_on = '2025-06-02'
      WHERE program_id = ${fixturePair(0).programId} AND youth_id = ${fixtureYouth(0)}
    `).rejects.toMatchObject({ code: '23P01', constraint_name: 'program_enrollments_one_program_per_youth' });
    expect(await sql`SELECT id FROM program_enrollments WHERE youth_id = ${fixtureYouth(0)}`).toHaveLength(2);
  });

  it('clips enrollment to inclusive cycle dates and ignores empty intersections', async () => {
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01', ends_on = '2025-06-01' WHERE id = ${fixturePair(0).cycleId}`;
    await sql`UPDATE program_cycles SET starts_on = '2025-06-02', ends_on = '2025-12-31' WHERE id = ${fixturePair(1).cycleId}`;
    await sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
      VALUES (${fixturePair(0).programId}, ${fixturePair(0).cycleId}, ${fixtureYouth(0)}, '2025-01-01'),
        (${fixturePair(1).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(0)}, '2025-01-01')
    `;

    await expect(sql`UPDATE program_cycles SET starts_on = '2025-06-01' WHERE id = ${fixturePair(1).cycleId}`)
      .rejects.toMatchObject({ code: '23P01' });
    await sql`UPDATE program_enrollments SET enrolled_on = '2026-01-01' WHERE program_id = ${fixturePair(1).programId}`;
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01' WHERE id = ${fixturePair(1).cycleId}`;
  });

  it('excludes open attendance history and rejects changing its mode into conflicting enrollment', async () => {
    await sql`UPDATE programs SET enrollment_required = FALSE WHERE id = ${fixturePair(1).programId}`;
    expect((await enroll(fixturePair(0))).statusCode).toBe(200);
    await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id)
      VALUES (${fixturePair(1).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(0)})`;

    const updated = await app.inject({ method: 'PUT', url: `/api/programs/${fixturePair(1).programId}`, headers: { authorization: `Bearer ${token}` }, payload: { title: `Enrollment mode ${crypto.randomUUID()}`, enrollmentRequired: true, categoryIds: ['session'] } });
    expect(updated.statusCode).toBe(409);
    expect((await enroll(fixturePair(1))).statusCode).toBe(409);
  });

  it('permits only one concurrent cross-program enrollment request', async () => {
    const responses = await Promise.all(pairs.map(pair => enroll(pair)));

    expect(responses.map(response => response.statusCode).sort()).toEqual([200, 409]);
    expect(await sql`SELECT id FROM program_enrollments WHERE youth_id = ${fixtureYouth(0)}`).toHaveLength(1);
  });

  it('also enforces the invariant for concurrent raw inserts', async () => {
    const results = await Promise.allSettled(pairs.map(pair => sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id)
      VALUES (${pair.programId}, ${pair.cycleId}, ${fixtureYouth(0)})
    `));

    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(result => result.status === 'rejected');
    expect(rejected).toMatchObject({ status: 'rejected', reason: { code: expect.stringMatching(/^(23P01|40P01)$/) } });
    expect(await sql`SELECT id FROM program_enrollments WHERE youth_id = ${fixtureYouth(0)}`).toHaveLength(1);
  });

  it('prevents bypassing the derived period and preserves parent values', async () => {
    const [programBefore] = await sql`SELECT title, enrollment_required FROM programs WHERE id = ${fixturePair(0).programId}`;
    const [cycleBefore] = await sql`SELECT title, starts_on, ends_on FROM program_cycles WHERE id = ${fixturePair(0).cycleId}`;
    expect((await enroll(fixturePair(0))).statusCode).toBe(200);
    await sql`UPDATE program_enrollments SET effective_period = 'empty'::daterange WHERE youth_id = ${fixtureYouth(0)}`;

    expect((await enroll(fixturePair(1))).statusCode).toBe(409);
    expect((await sql`SELECT title, enrollment_required FROM programs WHERE id = ${fixturePair(0).programId}`)[0]).toEqual(programBefore);
    expect((await sql`SELECT title, starts_on, ends_on FROM program_cycles WHERE id = ${fixturePair(0).cycleId}`)[0]).toEqual(cycleBefore);
  });

  it('aborts a stale repeatable-read cycle edit after an enrollment commits', async () => {
    await sql`UPDATE program_cycles SET starts_on = '2025-01-01', ends_on = '2025-05-31' WHERE id = ${fixturePair(0).cycleId}`;
    await sql`UPDATE program_cycles SET starts_on = '2025-06-01', ends_on = '2025-12-31' WHERE id = ${fixturePair(1).cycleId}`;
    await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
      VALUES (${fixturePair(1).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(0)}, '2025-01-01')`;

    const staleEdit = sql.begin('isolation level repeatable read', async trx => {
      await trx`SELECT id FROM program_cycles WHERE id = ${fixturePair(0).cycleId}`;
      await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES (${fixturePair(0).programId}, ${fixturePair(0).cycleId}, ${fixtureYouth(0)}, '2025-01-01')`;
      await trx`UPDATE program_cycles SET ends_on = '2025-06-01' WHERE id = ${fixturePair(0).cycleId}`;
    });

    await expect(staleEdit).rejects.toMatchObject({ code: '40001' });
    expect((await sql`SELECT ends_on FROM program_cycles WHERE id = ${fixturePair(0).cycleId}`)[0]?.endsOn).toBe('2025-05-31');
  });

  it('serializes concurrent program mode changes across shared cycles', async () => {
    await sql`UPDATE programs SET enrollment_required = FALSE WHERE id = ANY(${sql.array(pairs.map(pair => pair.programId))}::uuid[])`;
    await sql`
      INSERT INTO program_cycle_assignments (program_id, cycle_id)
      VALUES (${fixturePair(0).programId}, ${fixturePair(1).cycleId}), (${fixturePair(1).programId}, ${fixturePair(0).cycleId})
    `;
    const enrollmentIds = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()].sort() as [string, string, string, string];
    await sql`
      INSERT INTO program_enrollments (id, program_id, cycle_id, youth_id)
      VALUES (${enrollmentIds[0]}, ${fixturePair(0).programId}, ${fixturePair(0).cycleId}, ${fixtureYouth(0)}),
        (${enrollmentIds[1]}, ${fixturePair(0).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(0)}),
        (${enrollmentIds[2]}, ${fixturePair(1).programId}, ${fixturePair(1).cycleId}, ${fixtureYouth(1)}),
        (${enrollmentIds[3]}, ${fixturePair(1).programId}, ${fixturePair(0).cycleId}, ${fixtureYouth(1)})
    `;

    // Child refresh order visits the two shared cycles in opposite directions.
    const responses = await Promise.all(pairs.map(pair => app.inject({ method: 'PUT', url: `/api/programs/${pair.programId}`, headers: { authorization: `Bearer ${token}` }, payload: { title: `Mode changed ${pair.programId}`, enrollmentRequired: true, categoryIds: ['session'] } })));

    expect(responses.map(response => response.statusCode)).toEqual([200, 200]);
    const programs = await sql`SELECT enrollment_required FROM programs WHERE id = ANY(${sql.array(pairs.map(pair => pair.programId))}::uuid[])`;
    expect(programs).toEqual([{ enrollmentRequired: true }, { enrollmentRequired: true }]);
  });

});
