import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();
const missingId = '00000000-0000-4000-8000-000000000000';

describe('Program authorization before missing-record responses', () => {
  const users: string[] = [];
  const tokens: Record<string, string> = {};
  let programId: string;
  let cycleId: string;

  beforeAll(async () => {
    for (const [name, role] of [
      ['admin', 'admin'], ['assigned', 'staff'], ['unassigned', 'staff'],
    ] as const) {
      const user = await seedTestUser({ role });
      users.push(user.userId);
      tokens[name] = await createTestSession(user.userId);
      if (name === 'assigned') {
        const [program] = await sql<{ id: string }[]>`INSERT INTO programs (title) VALUES (${`Access ${randomUUID()}`}) RETURNING id`;
        if (!program) throw new Error('Failed to seed program');
        programId = program.id;
        await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${user.userId}, ${programId})`;
      }
    }
    const pair = await seedTestProgramCycle({ programId });
    cycleId = pair.cycleId;
  });

  afterAll(async () => {
    if (cycleId) await deleteTestProgramCycle(programId, cycleId);
    if (programId) await sql`DELETE FROM programs WHERE id = ${programId}`;
    for (const id of users) await deleteTestUser(id);
  });

  it.each([
    ['admin', 404], ['assigned', 403], ['unassigned', 403],
  ])('returns the authorized missing-program result for %s', async (user, status) => {
    const response = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: tokens[user]! }, payload: { programId: missingId, sessionType: 'Regular',
        title: 'Missing program', date: '2026-06-01', startTime: '10:00', endTime: '11:00', description: null } });

    expect(response.statusCode).toBe(status);
  });

  it('rejects a session for an existing program the staff member is not assigned to', async () => {
    const payload = { programId, sessionType: 'Regular', title: 'Unassigned program', date: '2026-06-01', startTime: '10:00', endTime: '11:00', description: null };
    const response = await app.inject({ method: 'POST', url: '/api/sessions', cookies: { session: tokens.unassigned! }, payload });

    expect(response.statusCode).toBe(403);
    expect(await sql`SELECT id FROM program_sessions WHERE program_id = ${programId} AND title = 'Unassigned program'`).toEqual([]);
  });

  it.each([
    ['admin', 'Program cycle not found'], ['assigned', 'Program cycle not found'], ['unassigned', 'Program not found'],
  ])('returns 404 for a missing cycle requested by %s, naming the program when it is out of reach', async (user, error) => {
    const response = await app.inject({ method: 'GET', url: `/api/programs/${programId}/cycles/${missingId}/enrollments`, cookies: { session: tokens[user]! } });

    expect(response.statusCode).toBe(404);
    expect(response.json().error).toBe(error);
  });
});
