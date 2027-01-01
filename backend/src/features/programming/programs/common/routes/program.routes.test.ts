import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();
const defaultSchedule = { defaultDayOfWeek: 'wednesday', defaultStartTime: '17:30', defaultEndTime: '19:30' };

describe('Programs API', () => {
  let adminUserId: string;
  let adminToken: string;
  let createdProgramId: string;
  let editableProgramId: string;
  const createdName = `Leadership ${Date.now()}`;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `program-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = await createTestSession(admin.userId);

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
  });

  it.each([
    ['no categories', { categoryIds: [] }],
    ['a repeated category', { categoryIds: ['session', 'session'] }],
    ['a non-boolean enrollment requirement', { enrollmentRequired: 'yes' }],
    ['half an age range', { minAge: 12 }],
    ['a reversed age range', { minAge: 19, maxAge: 16 }],
    ['an unknown weekday', { ...defaultSchedule, defaultDayOfWeek: 'holiday' }],
    ['an impossible start time', { ...defaultSchedule, defaultStartTime: '25:00' }],
    ['an end time before the start', { ...defaultSchedule, defaultStartTime: '20:00' }],
    ['an incomplete schedule', { ...defaultSchedule, defaultEndTime: null }],
  ])('rejects a program with %s', async (_problem, invalidFields) => {
    const payload = { title: createdName, categoryIds: ['session'], ...invalidFields };
    const response = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload });

    expect(response.statusCode).toBe(400);
  });

  it('returns 404 for an unknown program ID', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${crypto.randomUUID()}`, cookies: { session: adminToken }, payload: { title: `Unknown ${createdName}`, categoryIds: ['session'] } });

    expect(res.statusCode).toBe(404);
  });

  it('creates a program', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/programs', cookies: { session: adminToken }, payload: {
        title: ` ${createdName} `,
        enrollmentRequired: false,
        minAge: 14,
        maxAge: 18,
        ...defaultSchedule,
        categoryIds: ['session', 'planning_prep'],
      } });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual(expect.objectContaining({
      id: expect.any(String),
      title: createdName,
      enrollmentRequired: false,
      minAge: 14,
      maxAge: 18,
      ...defaultSchedule,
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

  it('edits a program', async () => {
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
      title: `Edited ${createdName}`,
      description: 'Updated program description',
      enrollmentRequired: true,
      minAge: 15,
      maxAge: 19,
      categoryIds: ['session', 'planning_prep', 'meeting'],
    }));
  });
});
