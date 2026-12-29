import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../test/db.ts';
import { createTestSession } from '../../../test/fixtures/authFixtures.ts';
import type { ProgramReference } from '../contracts/programReferenceData.schemas.ts';

const app = buildApp();

describe('Program reference data', () => {
  let adminId: string;
  let staffId: string;
  let unassignedId: string;
  let assigned: ProgramReference;
  let other: ProgramReference;

  /** Requests a program lookup. @example get('/programs?scope=assigned', [], unassignedId) */
  const get = async (path: string, permissions: string[], userId = staffId) => app.inject({
    method: 'GET', url: `/api/reference-data${path}`, cookies: { session: await createTestSession(userId, permissions) },
  });

  beforeAll(async () => {
    adminId = (await seedTestUser({ role: 'admin' })).userId;
    staffId = (await seedTestUser({ role: 'staff' })).userId;
    unassignedId = (await seedTestUser({ role: 'staff' })).userId;
    const stamp = crypto.randomUUID();
    const [first, second] = await sql<ProgramReference[]>`
      INSERT INTO programs (title) VALUES (${`Assigned reference ${stamp}`}), (${`Other reference ${stamp}`}) RETURNING id, title
    `;
    if (!first || !second) throw new Error('Failed to seed programs');
    assigned = first;
    other = second;
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${assigned.id})`;
    await sql`INSERT INTO program_has_categories (program_id, category_id) VALUES (${assigned.id}, 'meeting'), (${other.id}, 'meeting')`;
  });

  afterAll(async () => {
    await sql`DELETE FROM user_program_assignments WHERE program_id = ${assigned.id}`;
    await sql`DELETE FROM programs WHERE id IN ${sql([assigned.id, other.id])}`;
    for (const id of [adminId, staffId, unassignedId]) await deleteTestUser(id);
  });

  it('requires read:programs for the full program and category lists', async () => {
    for (const path of ['/programs', '/programs?includeInternal=true', '/program-categories']) {
      expect((await get(path, ['write:programs', 'read:hours', 'read:tasks', 'write:accounts'])).statusCode).toBe(403);
    }
  });

  it('lists every youth program, adding Operations only when internal programs are requested', async () => {
    const operations = { id: expect.any(String), title: 'Operations' };
    const youthPrograms = await get('/programs', ['read:programs']);
    const withInternal = await get('/programs?includeInternal=true', ['read:programs']);

    expect(youthPrograms.statusCode).toBe(200);
    expect(youthPrograms.json()).toEqual(expect.arrayContaining([assigned, other]));
    expect(youthPrograms.json()).not.toContainEqual(operations);
    expect(withInternal.json()).toEqual(expect.arrayContaining([assigned, other, operations]));
  });

  it('lists assigned programs without a permission, and every program for administrators', async () => {
    const own = await get('/programs?scope=assigned', []);

    expect(own.statusCode).toBe(200);
    expect(own.json()).toEqual([assigned]);
    expect((await get('/programs?scope=assigned', [], unassignedId)).json()).toEqual([]);
    expect((await get('/programs?scope=assigned', [], adminId)).json()).toEqual(expect.arrayContaining([assigned, other]));
  });

  it('lists every category, or only those enabled for an accessible program', async () => {
    const meeting = { id: 'meeting', name: 'Meeting' };
    const load = async (query: string, userId = staffId) => (await get(`/program-categories${query}`, ['read:programs'], userId)).json();

    expect(await load('')).toEqual(expect.arrayContaining([meeting, { id: 'session', name: 'Session' }]));
    expect(await load(`?programId=${assigned.id}`)).toEqual([meeting]);
    expect(await load(`?programId=${other.id}`)).toEqual([]);
    expect(await load(`?programId=${other.id}`, adminId)).toEqual([meeting]);
  });

  it('rejects unknown scopes, filters, and malformed program IDs', async () => {
    for (const path of ['/programs?scope=all', '/programs?assignedOnly=true', '/program-categories?programId=invalid']) {
      expect((await get(path, ['read:programs'])).statusCode).toBe(400);
    }
  });
});
