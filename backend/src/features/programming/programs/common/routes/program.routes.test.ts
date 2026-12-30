import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Programs API', () => {
  let staffUserId: string;
  let staffToken: string;
  let adminUserId: string;
  let adminToken: string;
  let softSkillsProgramId: string;
  let createdProgramId: string;
  let editableProgramId: string;
  const createdName = `Leadership ${Date.now()}`;

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `program-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUserId = staff.userId;
    staffToken = await createTestSession(staff.userId);
    const admin = await seedTestUser({ email: `program-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = await createTestSession(admin.userId);

    const [softSkills] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE title = 'Soft Skills'
    `;
    if (!softSkills) throw new Error('Soft Skills program missing');
    softSkillsProgramId = softSkills.id;
    await sql`
      INSERT INTO user_program_assignments (user_id, program_id)
      VALUES (${staffUserId}, ${softSkillsProgramId})
    `;
    const [editableProgram] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Editable ${createdName}`}) RETURNING id
    `;
    if (!editableProgram) throw new Error('Failed to seed editable program');
    editableProgramId = editableProgram.id;
  });

  afterAll(async () => {
    if (createdProgramId) await sql`DELETE FROM programs WHERE id = ${createdProgramId}`;
    if (editableProgramId) await sql`DELETE FROM programs WHERE id = ${editableProgramId}`;
    await deleteTestUser(adminUserId);
    await deleteTestUser(staffUserId);
  });

  it('requires read:programs to list programs', async () => {
    const session = await createTestSession(adminUserId, ['write:programs', 'read:sessions', 'write:accounts']);
    const response = await app.inject({ method: 'GET', url: '/api/programs', cookies: { session } });

    expect(response.statusCode).toBe(403);
  });

  it('rejects program creation by staff', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: staffToken }, payload: { title: 'Staff Program' } });

    expect(res.statusCode).toBe(403);
  });

  it('rejects program edits by staff', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${softSkillsProgramId}`, cookies: { session: staffToken }, payload: { title: 'Staff Program', enrollmentRequired: true } });

    expect(res.statusCode).toBe(403);
  });

  it('requires at least one unique category when saving a program', async () => {
    const empty = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'No categories', categoryIds: [] } });
    const duplicate = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'Duplicate categories', categoryIds: ['session', 'session'] } });

    expect(empty.statusCode).toBe(400);
    expect(duplicate.statusCode).toBe(400);
  });

  it.each(['yes', 'enrolled', 1, null])('rejects non-boolean enrollment requirement %p', async (enrollmentRequired) => {
    const response = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'Invalid enrollment requirement', enrollmentRequired } });

    expect(response.statusCode).toBe(400);
  });

  it('requires a complete valid age range', async () => {
    const missingMaximum = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'Incomplete Age Range', minAge: 12 } });
    const reversedRange = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'Reversed Age Range', minAge: 19, maxAge: 16 } });

    expect(missingMaximum.statusCode).toBe(400);
    expect(reversedRange.statusCode).toBe(400);
  });

  it('rejects invalid scheduling defaults', async () => {
    for (const defaults of [
      { defaultStartTime: '25:00' },
      { defaultStartTime: '20:00', defaultEndTime: '19:00' },
      { defaultDayOfWeek: 'holiday' },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: 'Invalid scheduling defaults', ...defaults } });
      expect(response.statusCode).toBe(400);
    }
  });

  it('returns 404 for an unknown program ID', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${crypto.randomUUID()}`, cookies: { session: adminToken }, payload: { title: `Unknown ${createdName}`, categoryIds: ['session'] } });

    expect(res.statusCode).toBe(404);
  });

  it('allows admins to create a program', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: {
        title: ` ${createdName} `,
        enrollmentRequired: false,
        minAge: 14,
        maxAge: 18,
        defaultDayOfWeek: 'wednesday',
        defaultStartTime: '17:30',
        defaultEndTime: '19:30',
        categoryIds: ['session', 'planning_prep'],
      } });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual(expect.objectContaining({
      id: expect.any(String),
      title: createdName,
      enrollmentRequired: false,
      minAge: 14,
      maxAge: 18,
      defaultDayOfWeek: 'wednesday',
      defaultStartTime: '17:30',
      defaultEndTime: '19:30',
      categoryIds: ['session', 'planning_prep'],
    }));
    createdProgramId = res.json().id;
  });

  it('defaults new programs to requiring enrollment', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: { title: `Default enrollment ${Date.now()}`, categoryIds: ['session'] } });

    expect(response.statusCode).toBe(201);

    try {
      expect(response.json().enrollmentRequired).toBe(true);

      const [stored] = await sql`SELECT enrollment_required FROM programs WHERE id = ${response.json().id}`;
      expect(stored?.enrollmentRequired).toBe(true);
    } finally {
      await sql`DELETE FROM programs WHERE id = ${response.json().id}`;
    }
  });

  it('allows admins to edit a program', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${editableProgramId}`, cookies: { session: adminToken }, payload: {
        title: `Edited ${createdName}`,
        description: 'Updated program description',
        enrollmentRequired: true,
        minAge: 15,
        maxAge: 19,
        categoryIds: ['session', 'planning_prep', 'meeting'],
      } });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(expect.objectContaining({
      id: editableProgramId,
      description: 'Updated program description',
      enrollmentRequired: true,
      minAge: 15,
      maxAge: 19,
      categoryIds: ['session', 'planning_prep', 'meeting'],
    }));
  });
});
