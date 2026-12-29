import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../test/db.ts';
import { createTestSession } from '../../test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Page-authorized reference data', () => {
  let adminId: string;
  let staffId: string;
  let sharedId: string;
  let unrelatedId: string;
  let inactiveId: string;
  let managerId: string;
  let assignedProgramId: string;
  let otherProgramId: string;
  let cycleId: string;
  let schoolId: string;
  let youthId: string;

  const get = async (path: string, permissions: string[], id = staffId) => app.inject({ method: 'GET', url: `/api${path}`, cookies: { session: await createTestSession(id, permissions) } });

  beforeAll(async () => {
    const stamp = Date.now();
    const admin = await seedTestUser({ role: 'admin' });
    const staff = await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Owner' });
    const shared = await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Coworker' });
    const unrelated = await seedTestUser({ role: 'staff', firstName: 'Reference', lastName: 'Unrelated' });
    const inactive = await seedTestUser({ role: 'staff' });
    const manager = await seedTestUser({ role: 'project_manager' });
    managerId = manager.userId;
    adminId = admin.userId;
    staffId = staff.userId;
    sharedId = shared.userId;
    unrelatedId = unrelated.userId;
    inactiveId = inactive.userId;
    await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${inactiveId}`;

    const [assigned] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, description, min_age, max_age)
      VALUES (${`Assigned reference ${stamp}`}, 'Private scheduling detail', 12, 19) RETURNING id
    `;
    const [other] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Other reference ${stamp}`}) RETURNING id
    `;
    if (!assigned || !other) throw new Error('Failed to seed reference programs');
    assignedProgramId = assigned.id;
    otherProgramId = other.id;
    await sql`
      INSERT INTO user_program_assignments (user_id, program_id)
      VALUES (${staffId}, ${assignedProgramId}), (${sharedId}, ${assignedProgramId}), (${managerId}, ${assignedProgramId})
    `;
    const [cycle] = await sql<{ id: string }[]>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES (${`Reference cycle ${stamp}`}, CURRENT_DATE - 1, CURRENT_DATE + 7) RETURNING id
    `;
    if (!cycle) throw new Error('Failed to seed reference cycle');
    cycleId = cycle.id;
    const [school] = await sql<{ id: string }[]>`
      INSERT INTO schools (name) VALUES (${`Reference school ${stamp}`}) RETURNING id
    `;
    if (!school) throw new Error('Failed to seed reference school');
    schoolId = school.id;
    const youth = await seedTestUser({ role: 'youth', firstName: 'Reference', lastName: 'Youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;
  });

  afterAll(async () => {
    for (const id of [adminId, staffId, sharedId, unrelatedId, inactiveId, managerId, youthId]) await deleteTestUser(id);
    await sql`DELETE FROM programs WHERE id IN (${assignedProgramId}, ${otherProgramId})`;
    await sql`DELETE FROM program_cycles WHERE id = ${cycleId}`;
    await sql`DELETE FROM schools WHERE id = ${schoolId}`;
  });

  it.each(['cycles', 'programs', 'program-categories', 'staff?feature=tasks', 'schools', 'youth'])('requires an entry capability for %s', async lookup => {
    expect((await get(`/reference-data/${lookup}`, [])).statusCode).toBe(403);
    expect((await get(`/reference-data/${lookup}`, ['write:hours'])).statusCode).toBe(403);
  });

  it.each([
    'read:programs', 'write:programs', 'read:sessions', 'read:tasks', 'read:hours',
    'read:youth_profiles', 'read:outreach', 'read:accounts',
  ])('allows minimal cycle metadata for %s', async permission => {
    const cycles = await get('/reference-data/cycles', [permission]);
    expect(cycles.statusCode).toBe(200);
    expect(cycles.json()).toContainEqual({
      id: cycleId, title: expect.any(String), startsOn: expect.any(String), endsOn: expect.any(String), status: 'active',
    });
    for (const cycle of cycles.json()) expect(Object.keys(cycle).sort()).toEqual(['endsOn', 'id', 'startsOn', 'status', 'title']);
  });

  it('requires program read access for program titles and categories', async () => {
    const programs = await get('/reference-data/programs', ['read:programs']);
    expect(programs.statusCode).toBe(200);
    expect(programs.json()).toContainEqual({ id: assignedProgramId, title: expect.any(String) });
    expect(programs.json()).toContainEqual({ id: otherProgramId, title: expect.any(String) });
    for (const program of programs.json()) expect(Object.keys(program).sort()).toEqual(['id', 'title']);

    for (const permission of ['write:programs', 'read:hours', 'read:tasks', 'write:accounts']) {
      expect((await get('/reference-data/programs', [permission])).statusCode).toBe(403);
      expect((await get('/reference-data/program-categories', [permission])).statusCode).toBe(403);
    }
  });

  it('serves only the enabled categories of an accessible program when one is supplied', async () => {
    await sql`INSERT INTO program_has_categories (program_id, category_id) VALUES (${assignedProgramId}, 'meeting'), (${otherProgramId}, 'meeting')`;
    const path = '/reference-data/program-categories';
    const matching = await get(`${path}?programId=${assignedProgramId}`, ['read:programs']);
    expect(matching.statusCode).toBe(200);
    expect(matching.json()).toEqual([{ id: 'meeting', name: 'Meeting' }]);
    expect((await get(`${path}?programId=${otherProgramId}`, ['read:programs'])).json()).toEqual([]);
    expect((await get(`${path}?programId=${otherProgramId}`, ['read:programs'], adminId)).json()).toEqual([{ id: 'meeting', name: 'Meeting' }]);
    expect((await get(path, ['read:programs'])).json()).toContainEqual({ id: 'session', name: 'Session' });
    expect((await get(`${path}?programId=invalid`, ['read:programs'])).statusCode).toBe(400);
  });

  it('validates scope and returns assigned labels through program policy', async () => {
    const assigned = await get('/reference-data/programs?scope=assigned', ['read:sessions']);
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json()).toEqual([{ id: assignedProgramId, title: expect.any(String) }]);
    const admin = await get('/reference-data/programs?scope=assigned', ['read:programs'], adminId);
    expect(admin.json()).toContainEqual({ id: otherProgramId, title: expect.any(String) });
    expect((await get('/reference-data/programs?scope=all', ['read:sessions'])).statusCode).toBe(400);
    expect((await get('/reference-data/programs?assignedOnly=true', ['read:sessions'])).statusCode).toBe(400);
  });

  it('serves own assigned labels without a feature permission while protecting unrestricted labels', async () => {
    const assigned = await get('/reference-data/programs?scope=assigned', []);
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json()).toEqual([{ id: assignedProgramId, title: expect.any(String) }]);
    const unassigned = await get('/reference-data/programs?scope=assigned', [], unrelatedId);
    expect(unassigned.statusCode).toBe(200);
    expect(unassigned.json()).toEqual([]);

    expect((await get('/reference-data/programs', [])).statusCode).toBe(403);

    expect((await get('/programs', ['write:accounts'])).statusCode).toBe(403);
    expect((await get('/reference-data/cycles', ['write:accounts'])).statusCode).toBe(403);
    expect((await get('/reference-data/cycles', [])).statusCode).toBe(403);
  });

  it('allows only school labels for school readers', async () => {
    for (const permission of ['write:schools', 'read:youth_profiles']) {
      expect((await get('/reference-data/schools', [permission])).statusCode).toBe(403);
    }
    const response = await get('/reference-data/schools', ['read:schools']);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toContainEqual({ id: schoolId, name: expect.any(String) });
    for (const school of response.json()) expect(Object.keys(school).sort()).toEqual(['id', 'name']);
  });

  it('allows only youth names for youth profile readers', async () => {
    const response = await get('/reference-data/youth', ['read:youth_profiles']);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toContainEqual({ id: youthId, firstName: 'Reference', lastName: 'Youth' });
    for (const youth of response.json()) expect(Object.keys(youth).sort()).toEqual(['firstName', 'id', 'lastName']);
  });

  it.each(['tasks', 'hours'])('requires staff read access and applies the %s write capability', async feature => {
    const other = feature === 'tasks' ? 'hours' : 'tasks';
    expect((await get(`/reference-data/staff?feature=${feature}`, [`read:${feature}`, `write:${feature}`])).statusCode).toBe(403);
    const readOnly = await get(`/reference-data/staff?feature=${feature}`, ['read:staff', `write:${other}`]);
    expect(readOnly.statusCode).toBe(200);
    expect(readOnly.json().every((staffMember: { writable: boolean }) => !staffMember.writable)).toBe(true);

    const scoped = await get(`/reference-data/staff?feature=${feature}`, ['read:staff', `write:${feature}`]);
    expect(scoped.statusCode).toBe(200);
    expect(scoped.json()).toEqual(expect.arrayContaining([
      { id: staffId, firstName: 'Reference', lastName: 'Owner', role: 'staff', writable: true },
      { id: sharedId, firstName: 'Reference', lastName: 'Coworker', role: 'staff', writable: false },
    ]));
    expect(scoped.json().map((staffMember: { id: string }) => staffMember.id)).not.toContain(unrelatedId);
    expect(scoped.json().map((staffMember: { id: string }) => staffMember.id)).not.toContain(inactiveId);

    const unrelated = await get(`/reference-data/staff?feature=${feature}`, ['read:staff', `write:${feature}`], unrelatedId);
    expect(unrelated.json()).toEqual([expect.objectContaining({ id: unrelatedId, writable: true })]);
    const admin = await get(`/reference-data/staff?feature=${feature}`, ['read:staff', `write:${feature}`], adminId);
    expect(admin.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: staffId, writable: true }),
      expect.objectContaining({ id: unrelatedId, writable: true }),
    ]));
    expect(admin.json().map((staffMember: { id: string }) => staffMember.id)).not.toContain(inactiveId);
  });

  it.each(['tasks', 'hours'])('keeps project managers in %s staff with staff read and write scope', async feature => {
    const permissions = ['read:staff', `write:${feature}`];
    const manager = await get(`/reference-data/staff?feature=${feature}`, permissions, managerId);

    expect(manager.statusCode).toBe(200);
    expect(manager.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: managerId, role: 'project_manager', writable: true }),
      expect.objectContaining({ id: sharedId, writable: false }),
    ]));
    expect(manager.json().map((staffMember: { id: string }) => staffMember.id)).not.toContain(unrelatedId);

    const staff = await get(`/reference-data/staff?feature=${feature}`, permissions);
    expect(staff.json()).toContainEqual(expect.objectContaining({ id: managerId, writable: false }));
    const admin = await get(`/reference-data/staff?feature=${feature}`, permissions, adminId);
    expect(admin.json()).toContainEqual(expect.objectContaining({ id: managerId, writable: true }));
  });

  it('requires a valid staff feature', async () => {
    for (const suffix of ['', '?feature=schools']) {
      expect((await get(`/reference-data/staff${suffix}`, ['read:staff'])).statusCode).toBe(400);
    }
  });

  it('keeps task and hours choices behind their own feature permissions', async () => {
    const tasks = await get('/tasks/reference-data', ['read:tasks']);
    expect(tasks.statusCode).toBe(200);
    expect(Object.keys(tasks.json()).sort()).toEqual(['categories', 'schedules', 'statuses']);
    expect(tasks.json().categories).toContainEqual({ id: 'planning_prep', name: 'Planning / Prep' });
    expect(tasks.json().categories).toContainEqual({ id: 'session', name: 'Session' });
    expect(tasks.json().statuses).toEqual([{ id: 'open', name: 'Open' }, { id: 'closed', name: 'Closed' }]);
    expect((await get('/tasks/reference-data', ['read:hours'])).statusCode).toBe(403);
    expect((await get('/hours/reference-data', ['read:tasks'])).statusCode).toBe(403);
  });

  it('serves Sessions scheduling references with only session-read permission and retains management boundaries', async () => {
    const sessions = await get('/sessions/reference-data', ['read:sessions']);
    expect(sessions.statusCode).toBe(200);
    expect(Object.keys(sessions.json()).sort()).toEqual(['programs', 'sessionTypes', 'statuses']);
    expect(sessions.json().programs).toEqual([expect.objectContaining({
      id: assignedProgramId, description: 'Private scheduling detail', minAge: 12, maxAge: 19,
      defaultDayOfWeek: null, defaultStartTime: null,
      defaultEndTime: null, nextSessionDate: null, enrollmentRequired: true,
    })]);
    expect(Array.isArray(sessions.json().sessionTypes)).toBe(true);
    expect((await get('/sessions/reference-data', ['read:tasks'])).statusCode).toBe(403);
    for (const path of ['/programs', '/programs/cycle-assignments']) {
      expect((await get(path, ['read:sessions'])).statusCode).toBe(403);
    }
    expect((await get('/reference-data/schools', ['read:tasks'])).statusCode).toBe(403);
  });

  it('includes Operations only when internal programs are requested', async () => {
    const withInternal = await get('/reference-data/programs?includeInternal=true', ['read:programs']);
    const youthWork = await get('/reference-data/programs', ['read:programs']);
    const forbidden = await get('/reference-data/programs?includeInternal=true', ['read:youth_profiles']);

    expect(withInternal.statusCode).toBe(200);
    expect(withInternal.json()).toContainEqual({ id: expect.any(String), title: 'Operations' });
    expect(youthWork.statusCode).toBe(200);
    expect(youthWork.json()).not.toContainEqual(expect.objectContaining({ title: 'Operations' }));
    expect(forbidden.statusCode).toBe(403);
  });
});
