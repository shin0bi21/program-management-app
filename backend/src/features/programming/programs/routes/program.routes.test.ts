import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

/** Reads a program's audit rows in save order. @example programAudits(programId) */
function programAudits(programId: string) {
  return sql<{ action: string; oldData: unknown; newData: unknown }[]>`
    SELECT action, old_data, new_data
    FROM audit_log
    WHERE table_name = 'programs' AND record_id = ${programId}
    ORDER BY created_at
  `;
}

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
    staffToken = generateToken(staff.userId, 'staff', staff.email);
    const admin = await seedTestUser({ email: `program-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = generateToken(admin.userId, 'admin', admin.email);

    const [softSkills] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE title = 'Soft Skills'
    `;
    softSkillsProgramId = softSkills.id;
    await sql`
      INSERT INTO user_program_assignments (user_id, program_id)
      VALUES (${staffUserId}, ${softSkillsProgramId})
    `;
    const [editableProgram] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Editable ${createdName}`}) RETURNING id
    `;
    editableProgramId = editableProgram.id;
  });

  afterAll(async () => {
    if (createdProgramId) await sql`DELETE FROM programs WHERE id = ${createdProgramId}`;
    if (editableProgramId) await sql`DELETE FROM programs WHERE id = ${editableProgramId}`;
    await deleteTestUser(adminUserId);
    await deleteTestUser(staffUserId);
  });

  it('allows admins to create a program', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: {
        title: ` ${createdName} `,
        enrollmentRequired: false,
        minAge: 14,
        maxAge: 18,
        defaultDayOfWeek: 'wednesday',
        defaultStartTime: '17:30',
        defaultEndTime: '19:30',
      } });

    expect(res.statusCode).toBe(201);
    expect(res.json().program).toEqual(expect.objectContaining({
      id: expect.any(String),
      title: createdName,
      enrollmentRequired: false,
      minAge: 14,
      maxAge: 18,
      defaultDayOfWeek: 'wednesday',
      defaultStartTime: '17:30',
      defaultEndTime: '19:30',
    }));
    expect(res.json()).toEqual({
      program: res.json().program, updatedProgramCycles: [], removedProgramCycles: [], createdProgramCycles: [], updatedYouth: [],
    });
    createdProgramId = res.json().program.id;

    const [metadata] = await sql<{ createdBy: string | null; updatedBy: string | null }[]>`
      SELECT created_by, updated_by
      FROM programs
      WHERE id = ${createdProgramId}
    `;
    expect(metadata).toEqual({ createdBy: adminUserId, updatedBy: adminUserId });
    expect(await programAudits(createdProgramId)).toEqual([
      { action: 'INSERT', oldData: null, newData: res.json().program },
    ]);
  });

  it('returns 404 for an unknown program ID without creating a program', async () => {
    const id = crypto.randomUUID();
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { title: `Unknown ${createdName}` } });

    expect(res.statusCode).toBe(404);
    expect(await sql`SELECT id FROM programs WHERE id = ${id}`).toEqual([]);
  });

  it('allows admins to edit a program', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${editableProgramId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
        title: `Edited ${createdName}`,
        description: 'Updated program description',
        enrollmentRequired: true,
        minAge: 15,
        maxAge: 19,
      } });

    expect(res.statusCode).toBe(200);
    expect(res.json().program).toEqual(expect.objectContaining({
      id: editableProgramId,
      description: 'Updated program description',
      enrollmentRequired: true,
      minAge: 15,
      maxAge: 19,
    }));

    const [metadata] = await sql<{ createdBy: string | null; updatedBy: string | null; updatedAfterCreate: boolean }[]>`
      SELECT created_by, updated_by, updated_at > created_at AS updated_after_create
      FROM programs
      WHERE id = ${editableProgramId}
    `;
    expect(metadata).toEqual({ createdBy: null, updatedBy: adminUserId, updatedAfterCreate: true });
    expect(await programAudits(editableProgramId)).toEqual([{
      action: 'UPDATE',
      oldData: expect.objectContaining({ id: editableProgramId, title: `Editable ${createdName}` }),
      newData: res.json().program,
    }]);
  });

  it('returns canonical retained program cycles and youth memberships after a program edit without expanding read capabilities', async () => {
    const [program] = await sql<{ id: string }[]>`INSERT INTO programs (title) VALUES (${`Program envelope ${Date.now()}`}) RETURNING id`;
    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT (CURRENT_DATE - 30)::text AS starts_on,
        (CURRENT_DATE + 30)::text AS ends_on
    `;
    const { cycleId } = await seedTestProgramCycle({ programId: program.id, ...dates });
    const youth = await seedTestUser({ role: 'youth', firstName: 'Envelope', lastName: 'Youth' });
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youth.userId})`;
    await sql`INSERT INTO program_enrollments (program_id, cycle_id, youth_id) VALUES (${program.id}, ${cycleId}, ${youth.userId})`;
    const title = `Renamed program ${Date.now()}`;

    try {
      const saved = await app.inject({ method: 'PUT', url: `/api/programs/${program.id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { title, enrollmentRequired: true, minAge: 13, maxAge: 18 } });
      expect(saved.statusCode).toBe(200);
      const programCycles = await app.inject({ method: 'GET', url: '/api/programs/cycle-assignments', headers: { authorization: `Bearer ${adminToken}` }, query: { programId: program.id } });
      const youthRows = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { search: 'Envelope Youth', paginate: 'true' } });
      expect(programCycles.statusCode).toBe(200);
      expect(youthRows.statusCode).toBe(200);
      expect(saved.json().updatedProgramCycles).toEqual(programCycles.json());
      expect(saved.json().updatedProgramCycles[0]).toMatchObject({ programId: program.id, program: title, minAge: 13, maxAge: 18 });
      expect(saved.json().updatedYouth).toEqual(youthRows.json().rows);
      expect(saved.json().updatedYouth[0].activeProgram).toEqual(expect.objectContaining({ programId: program.id, program: title }));
      expect(saved.json().removedProgramCycles).toEqual([]);
      expect(saved.json().createdProgramCycles).toEqual([]);

      const writer = generateToken(adminUserId, 'admin', undefined, ['write:programs']);
      const restricted = await app.inject({ method: 'PUT', url: `/api/programs/${program.id}`, headers: { authorization: `Bearer ${writer}` }, payload: { title, enrollmentRequired: true, minAge: 13, maxAge: 18 } });
      expect(restricted.statusCode).toBe(200);
      expect(restricted.json().updatedProgramCycles).toEqual([]);
      expect(restricted.json().updatedYouth).toEqual([]);
    } finally {
      await sql`DELETE FROM program_enrollments WHERE youth_id = ${youth.userId}`;
      await deleteTestUser(youth.userId);
      await deleteTestProgramCycle(program.id, cycleId);
      await sql`DELETE FROM programs WHERE id = ${program.id}`;
    }
  });

  it('rejects program creation by staff', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${staffToken}` }, payload: { title: 'Staff Program' } });

    expect(res.statusCode).toBe(403);
  });

  it('defaults new programs to requiring enrollment', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: { title: `Default enrollment ${Date.now()}` } });

    expect(response.statusCode).toBe(201);

    try {
      expect(response.json().program.enrollmentRequired).toBe(true);

      const [stored] = await sql`SELECT enrollment_required FROM programs WHERE id = ${response.json().program.id}`;
      expect(stored.enrollmentRequired).toBe(true);
    } finally {
      await sql`DELETE FROM programs WHERE id = ${response.json().program.id}`;
    }
  });

  it.each(['yes', 'enrolled', 1, null])('rejects non-boolean enrollment requirement %p', async (enrollmentRequired) => {
    const response = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Invalid enrollment requirement', enrollmentRequired } });

    expect(response.statusCode).toBe(400);
  });

  it('rejects program edits by staff', async () => {
    const res = await app.inject({ method: 'PUT', url: `/api/programs/${softSkillsProgramId}`, headers: { authorization: `Bearer ${staffToken}` }, payload: { title: 'Staff Program', enrollmentRequired: true } });

    expect(res.statusCode).toBe(403);
  });

  it('requires a complete valid age range', async () => {
    const missingMaximum = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Incomplete Age Range', minAge: 12 } });
    const reversedRange = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Reversed Age Range', minAge: 19, maxAge: 16 } });

    expect(missingMaximum.statusCode).toBe(400);
    expect(reversedRange.statusCode).toBe(400);
  });

  it('rejects invalid scheduling defaults', async () => {
    for (const defaults of [
      { defaultStartTime: '25:00' },
      { defaultStartTime: '20:00', defaultEndTime: '19:00' },
      { defaultDayOfWeek: 'holiday' },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/api/programs', headers: { authorization: `Bearer ${adminToken}` }, payload: { title: 'Invalid scheduling defaults', ...defaults } });
      expect(response.statusCode).toBe(400);
    }
  });
});
