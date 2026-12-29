import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../test/db.ts';
import { createTestSession } from '../../../test/fixtures/authFixtures.ts';
import type { StaffReference } from '../contracts/staffReferenceData.schemas.ts';

const app = buildApp();

describe('Staff reference data', () => {
  let adminId: string;
  let staffId: string;
  let coworkerId: string;
  let unrelatedId: string;
  let inactiveId: string;
  let programId: string;

  /** Requests the staff list. @example get(['read:staff'], '?feature=hours', adminId) */
  const get = async (permissions: string[], query = '', userId = staffId) => app.inject({
    method: 'GET', url: `/api/reference-data/staff${query}`, cookies: { session: await createTestSession(userId, permissions) },
  });

  beforeAll(async () => {
    adminId = (await seedTestUser({ role: 'admin' })).userId;
    staffId = (await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Owner' })).userId;
    coworkerId = (await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Coworker' })).userId;
    unrelatedId = (await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Unrelated' })).userId;
    inactiveId = (await seedTestUser({ role: 'staff' })).userId;
    await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${inactiveId}`;

    const [program] = await sql<Array<{ id: string }>>`
      INSERT INTO programs (title) VALUES (${`Staff reference ${crypto.randomUUID()}`}) RETURNING id
    `;
    if (!program) throw new Error('Failed to seed program');
    programId = program.id;
    await sql`
      INSERT INTO user_program_assignments (user_id, program_id)
      VALUES (${staffId}, ${programId}), (${coworkerId}, ${programId}), (${inactiveId}, ${programId})
    `;
  });

  afterAll(async () => {
    await sql`DELETE FROM user_program_assignments WHERE program_id = ${programId}`;
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    for (const id of [adminId, staffId, coworkerId, unrelatedId, inactiveId]) await deleteTestUser(id);
  });

  it('requires read:staff and rejects unknown filters', async () => {
    for (const query of ['', '?feature=tasks', '?feature=hours']) {
      expect((await get(['read:tasks', 'write:tasks', 'read:hours', 'write:hours'], query)).statusCode).toBe(403);
    }
    for (const query of ['?feature=schools', '?scope=assigned']) {
      expect((await get(['read:staff'], query)).statusCode).toBe(400);
    }
  });

  it('lists every active staff member as not writable without a feature', async () => {
    const response = await get(['read:staff', 'write:tasks', 'write:hours']);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expect.arrayContaining([
      { id: staffId, firstName: 'Reference', lastName: 'Owner', role: 'staff', writable: false },
      { id: unrelatedId, firstName: 'Reference', lastName: 'Unrelated', role: 'staff', writable: false },
    ]));
    expect(response.json<StaffReference[]>().map(row => row.id)).not.toContain(inactiveId);
  });

  it.each(['tasks', 'hours'])('lists active staff the user can see for %s, writable with its write permission', async feature => {
    const query = `?feature=${feature}`;
    const owner = { id: staffId, firstName: 'Reference', lastName: 'Owner', role: 'staff', writable: true };
    const coworker = { id: coworkerId, firstName: 'Reference', lastName: 'Coworker', role: 'staff', writable: false };

    const writer = await get(['read:staff', `write:${feature}`], query);
    expect(writer.json()).toEqual([coworker, owner]);

    const otherFeature = feature === 'tasks' ? 'hours' : 'tasks';
    const reader = await get(['read:staff', `write:${otherFeature}`], query);
    expect(reader.json()).toEqual([coworker, { ...owner, writable: false }]);

    const unrelated = await get(['read:staff', `write:${feature}`], query, unrelatedId);
    expect(unrelated.json()).toEqual([expect.objectContaining({ id: unrelatedId, writable: true })]);

    const admin = await get(['read:staff', `write:${feature}`], query, adminId);
    expect(admin.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: staffId, writable: true }),
      expect.objectContaining({ id: unrelatedId, writable: true }),
    ]));
    expect(admin.json<StaffReference[]>().map(row => row.id)).not.toContain(inactiveId);
  });
});
