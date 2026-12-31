import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Program attendance report', () => {
  let staffId: string;
  let staffToken: string;
  let youthIds: string[];
  let programIds: string[];
  let cycleId: string;

  beforeAll(async () => {
    const staff = await seedTestUser({ role: 'staff' });
    staffId = staff.userId;
    staffToken = await createTestSession(staffId);
    const attended = await seedTestUser({ role: 'youth', firstName: 'Alex' });
    const missed = await seedTestUser({ role: 'youth', firstName: 'Sam' });
    youthIds = [attended.userId, missed.userId];
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${attended.userId}), (${missed.userId})`;

    const programs = await sql<{ id: string }[]>`
      INSERT INTO programs (title)
      VALUES (${`Report assigned ${crypto.randomUUID()}`}), (${`Report unassigned ${crypto.randomUUID()}`})
      RETURNING id
    `;
    programIds = programs.map(program => program.id);
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${programIds[0]!})`;
    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT CURRENT_DATE - 30 AS starts_on, CURRENT_DATE + 30 AS ends_on
    `;
    if (!dates) throw new Error('Expected cycle dates');
    ({ cycleId } = await seedTestProgramCycle({ programId: programIds[0]!, ...dates }));

    // Finished sessions of two types, then marks the report must leave out: today, cancelled and before the cycle.
    const sessions = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, session_type, title, date, start_time, end_time, cancelled_at)
      VALUES
        (${programIds[0]!}, 'Regular', 'Report', CURRENT_DATE - 2, TIME '10:00', TIME '11:00', NULL),
        (${programIds[0]!}, 'Field Trip', 'Report', CURRENT_DATE - 1, TIME '10:00', TIME '11:00', NULL),
        (${programIds[0]!}, 'Regular', 'Report', CURRENT_DATE, TIME '10:00', TIME '11:00', NULL),
        (${programIds[0]!}, 'Regular', 'Report', CURRENT_DATE - 3, TIME '10:00', TIME '11:00', NOW()),
        (${programIds[0]!}, 'Regular', 'Report', CURRENT_DATE - 60, TIME '10:00', TIME '11:00', NULL)
      RETURNING id
    `;
    for (const [index, session] of sessions.entries()) {
      await sql`
        INSERT INTO attendance_records (session_id, youth_id, status)
        VALUES (${session.id}, ${attended.userId}, ${index === 1 ? 'late' : 'present'})
      `;
    }
    await sql`INSERT INTO attendance_records (session_id, youth_id, status) VALUES (${sessions[0]!.id}, ${missed.userId}, 'absent')`;
  });

  afterAll(async () => {
    await sql`DELETE FROM attendance_records WHERE youth_id = ANY(${sql.array(youthIds)}::uuid[])`;
    await sql`DELETE FROM program_sessions WHERE program_id = ANY(${sql.array(programIds)}::uuid[])`;
    await sql`DELETE FROM user_program_assignments WHERE user_id = ${staffId}`;
    await deleteTestProgramCycle(programIds[0]!, cycleId);
    await sql`DELETE FROM programs WHERE id = ANY(${sql.array(programIds)}::uuid[])`;
    for (const userId of [...youthIds, staffId]) await deleteTestUser(userId);
  });

  const load = (programId: string, cycle = cycleId, token = staffToken) => app.inject({
    method: 'GET', url: `/api/programs/${programId}/cycles/${cycle}/attendance`, cookies: { session: token },
  });

  it('requires read:attendance', async () => {
    const programsOnly = await createTestSession(staffId, ['read:programs', 'read:sessions']);

    expect((await load(programIds[0]!, cycleId, programsOnly)).statusCode).toBe(403);
  });

  it('rejects malformed IDs', async () => {
    expect((await load('invalid')).statusCode).toBe(400);
    expect((await load(programIds[0]!, 'invalid')).statusCode).toBe(400);
  });

  it('hides programs the user is not assigned to', async () => {
    expect((await load(programIds[1]!)).statusCode).toBe(404);
  });

  it('counts finished sessions attended by type and lists youth who attended none', async () => {
    const response = await load(programIds[0]!);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      expect.objectContaining({ youthId: youthIds[0], sessionCounts: { Regular: 1, 'Guest Speaker': 0, 'Field Trip': 1 } }),
      expect.objectContaining({ youthId: youthIds[1], sessionCounts: { Regular: 0, 'Guest Speaker': 0, 'Field Trip': 0 } }),
    ]);
  });

  it('returns nothing for an unknown cycle', async () => {
    const response = await load(programIds[0]!, '00000000-0000-4000-8000-000000000000');

    expect(response.json()).toEqual([]);
  });
});
