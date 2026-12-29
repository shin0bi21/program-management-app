import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProgramTableRow } from '../contracts/programTable.schemas.ts';
import crypto from 'crypto';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Programs table list', () => {
  let staffId: string;
  let adminId: string;
  let managerId: string;
  let staffToken: string;
  let adminToken: string;
  let managerToken: string;
  let assigned: Pick<ProgramTableRow, 'id' | 'title'>[];
  let unrelatedId: string;
  const prefix = `Program list ${crypto.randomUUID()}`;

  beforeAll(async () => {
    const staff = await seedTestUser({ role: 'staff' });
    const admin = await seedTestUser({ role: 'admin' });
    const manager = await seedTestUser({ role: 'project_manager' });
    staffId = staff.userId;
    adminId = admin.userId;
    managerId = manager.userId;
    staffToken = await createTestSession(staffId);
    adminToken = await createTestSession(adminId);
    managerToken = await createTestSession(managerId);

    const fixtures = Array.from({ length: 3 }, (_, index) => ({ title: `${prefix}-${index}` }));
    assigned = await Promise.all(fixtures.map(async fixture => {
      const [program] = await sql<Pick<ProgramTableRow, 'id' | 'title'>[]>`
        INSERT INTO programs (title) VALUES (${fixture.title}) RETURNING id, title
      `;
      if (!program) throw new Error(`Failed to seed program ${fixture.title}`);
      return program;
    }));
    await sql`
      INSERT INTO user_program_assignments ${sql(assigned.map(program => ({ user_id: staffId, program_id: program.id })), 'user_id', 'program_id')}
    `;
    const [unrelated] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`${prefix}-unrelated`}) RETURNING id
    `;
    if (!unrelated) throw new Error('Failed to seed unrelated program');
    unrelatedId = unrelated.id;
  });

  afterAll(async () => {
    const ids = [...assigned.map(program => program.id), unrelatedId];
    await sql`DELETE FROM user_program_assignments WHERE program_id = ANY(${sql.array(ids)}::uuid[])`;
    await sql`DELETE FROM programs WHERE id = ANY(${sql.array(ids)}::uuid[])`;
    await deleteTestUser(staffId);
    await deleteTestUser(adminId);
    await deleteTestUser(managerId);
  });

  /**
   * Requests programs visible to the selected test user.
   * @param token - Defaults to the assigned staff member's access token.
   * @param query - Optional list query parameters.
   * @example await list(adminToken) // programs visible to the administrator
   */
  const list = (token = staffToken, query?: Record<string, string>) => app.inject({
    method: 'GET', url: '/api/programs', query, cookies: { session: token },
  });

  it('limits staff to assigned programs while managers and administrators see every program', async () => {
    const scopedStaff = await list();
    expect(scopedStaff.statusCode).toBe(200);
    expect(scopedStaff.json().rows.map((row: ProgramTableRow) => row.id).sort())
      .toEqual(assigned.map(row => row.id).sort());

    for (const token of [managerToken, adminToken]) {
      const response = await list(token);
      expect(response.statusCode).toBe(200);
      expect(response.json().rows).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: unrelatedId, type: 'youth' }),
        expect.objectContaining({ title: 'Operations', type: 'internal', enrollmentRequired: null }),
      ]));
    }
  });

  it('returns the same complete program projection as an authoritative update', async () => {
    const program = assigned[2];
    if (!program) throw new Error('Expected third assigned program');
    const updated = await app.inject({ method: 'PUT', url: `/api/programs/${program.id}`, cookies: { session: adminToken }, payload: { title: program.title, description: 'Edited table row', enrollmentRequired: false, minAge: 12, maxAge: 16, categoryIds: ['session', 'planning_prep'] } });
    expect(updated.statusCode).toBe(200);

    const response = await list();
    expect(response.statusCode).toBe(200);
    expect(response.json().rows.find((row: ProgramTableRow) => row.id === program.id)).toEqual(updated.json().program);
    expect(updated.json().program).toEqual(expect.objectContaining({
      type: 'youth', description: 'Edited table row', enrollmentRequired: false, minAge: 12, maxAge: 16,
      defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
    }));
  });

  it('shows an internal program to staff assigned to it', async () => {
    const isOperations = expect.objectContaining({ title: 'Operations', type: 'internal' });
    expect((await list()).json().rows).not.toContainEqual(isOperations);

    await sql`INSERT INTO user_program_assignments (user_id, program_id) SELECT ${staffId}, id FROM programs WHERE title = 'Operations'`;
    try {
      expect((await list()).json().rows).toContainEqual(isOperations);
    } finally {
      await sql`DELETE FROM user_program_assignments WHERE user_id = ${staffId} AND program_id IN (SELECT id FROM programs WHERE title = 'Operations')`;
    }
  });

  it('requires the explicit program read capability', async () => {
    const denied = await createTestSession(adminId, ['write:programs']);
    expect((await list(denied)).statusCode).toBe(403);
  });

  it.each<Record<string, string>>([
    { cursor: 'not-a-cursor' },
    { sort: 'unsupported' }, { direction: 'sideways' },
  ])('rejects malformed pagination %j', async query => {
    expect((await list(staffToken, query)).statusCode).toBe(400);
  });
});
