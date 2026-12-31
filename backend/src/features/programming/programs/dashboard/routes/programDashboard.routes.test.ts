import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Program overview', () => {
  let staffId: string;
  let staffToken: string;
  let programIds: string[];

  beforeAll(async () => {
    const staff = await seedTestUser({ role: 'staff' });
    staffId = staff.userId;
    staffToken = await createTestSession(staffId);
    const programs = await sql<{ id: string }[]>`
      INSERT INTO programs (title)
      VALUES (${`Overview assigned ${crypto.randomUUID()}`}), (${`Overview unassigned ${crypto.randomUUID()}`})
      RETURNING id
    `;
    programIds = programs.map(program => program.id);
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${programIds[0]!})`;
  });

  afterAll(async () => {
    await sql`DELETE FROM user_program_assignments WHERE user_id = ${staffId}`;
    await sql`DELETE FROM programs WHERE id = ANY(${sql.array(programIds)}::uuid[])`;
    await deleteTestUser(staffId);
  });

  const load = (programId: string, token = staffToken) => app.inject({
    method: 'GET', url: `/api/programs/${programId}/overview`, cookies: { session: token },
  });

  it('requires read:programs', async () => {
    const attendanceOnly = await createTestSession(staffId, ['read:attendance']);

    expect((await load(programIds[0]!, attendanceOnly)).statusCode).toBe(403);
  });

  it('rejects a malformed program ID', async () => {
    expect((await load('invalid')).statusCode).toBe(400);
  });

  it('hides programs the user is not assigned to', async () => {
    expect((await load(programIds[1]!)).statusCode).toBe(404);
  });

  it('returns the overview of an assigned program', async () => {
    const response = await load(programIds[0]!);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ currentCycle: null });
  });
});
