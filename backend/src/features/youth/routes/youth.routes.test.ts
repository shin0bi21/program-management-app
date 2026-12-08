import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProgramCycleKey } from '../../programming/programs/services/programCycles/programCycleRowQuery.ts';
import { randomUUID } from 'crypto';
import { buildApp } from '../../../app.ts';
import { deleteTestProgramCycle, seedTestProgramCycle, seedTestUser, deleteTestUser, sql } from '../../../common/test/db.ts';
import { generateToken, generateExpiredToken, deleteTestYouth } from './youthTestHelpers.ts';

const app = buildApp();

const baseYouth = {
  firstName: 'Jamie',
  lastName: 'Test',
  dateOfBirth: '2012-06-15',
};

describe('Youth API', () => {
  let adminUserId: string;
  let adminToken: string;
  let softSkillsProgramId: string;
  let softSkillsCycleId: string;

  beforeAll(async () => {
    const admin = await seedTestUser({ email: `youth-admin-${Date.now()}@test.local`, role: 'admin' });
    adminUserId = admin.userId;
    adminToken = generateToken(admin.userId, 'admin', admin.email);
    const [program] = await sql<{ id: string }[]>`SELECT id FROM programs WHERE title = 'Soft Skills'`;
    softSkillsProgramId = program.id;
    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT (CURRENT_DATE - 30)::text AS starts_on,
        (CURRENT_DATE + 30)::text AS ends_on
    `;
    ({ cycleId: softSkillsCycleId } = await seedTestProgramCycle({
      programId: softSkillsProgramId,
      name: `Youth Test ${Date.now()}`,
      ...dates,
    }));
  });

  afterAll(async () => {
    await deleteTestProgramCycle(softSkillsProgramId, softSkillsCycleId);
    await deleteTestUser(adminUserId);
  });

  // GET /api/youth

  describe('GET /api/youth', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/youth' });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/token/i);
    });

    it.each(['age', 'grade', 'status', 'completedPrograms'])('rejects the removed %s sort', async sort => {
      const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { sort } });
      expect(res.statusCode).toBe(400);
    });

    it('projects only eligible active enrolled programs', async () => {
      const surname = `ProgramSort${randomUUID().replace(/[0-9]/g, digit => String.fromCharCode(97 + Number(digit)))}`;
      const youthIds: string[] = [];
      const fixtures: ProgramCycleKey[] = [];
      const [today] = await sql<{ date: string }[]>`
        SELECT CURRENT_DATE::text AS date
      `;
      const [openProgram] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE enrollment_required = FALSE LIMIT 1
      `;
      const [jobProgram] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE title = 'Job Readiness'
      `;

      try {
        for (let index = 0; index < 3; index += 1) {
          const saved = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, lastName: surname } });
          expect(saved.statusCode).toBe(201);
          youthIds.push(saved.json().id);
        }

        for (const [programId, name, startsOn, endsOn] of [
          [jobProgram.id, 'Zulu current', today.date, today.date],
          [softSkillsProgramId, 'Alpha current', today.date, today.date],
          [softSkillsProgramId, 'Alpha completed', '2000-01-01', '2000-12-31'],
          [jobProgram.id, 'Zulu completed', '2000-01-01', '2000-12-31'],
          [jobProgram.id, 'Future', '2999-01-01', '2999-12-31'],
        ] as const) {
          fixtures.push(await seedTestProgramCycle({ programId, name: `${name} ${surname}`, startsOn, endsOn }));
        }
        fixtures.push(await seedTestProgramCycle({ programId: openProgram.id, name: `Open ${surname}` }));

        for (const [fixtureIndex, youthIndex, withdrawn] of [
          [0, 0, false], [1, 1, false], [2, 0, false], [3, 1, false],
          [0, 2, true], [2, 2, true], [4, 2, false], [5, 2, false],
        ] as const) {
          const fixture = fixtures[fixtureIndex];
          await sql`
            INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
            VALUES (${fixture.programId}, ${fixture.cycleId}, ${youthIds[youthIndex]},
              '2000-01-01', ${withdrawn ? '2000-06-01' : null})
          `;
        }

        const response = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { search: surname, paginate: 'true' } });

        expect(response.statusCode).toBe(200);
        expect(response.json().rows).toHaveLength(3);
        expect(response.json().rows).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: youthIds[0], activeProgram: { programId: jobProgram.id, program: 'Job Readiness' } }),
          expect.objectContaining({ id: youthIds[1], activeProgram: { programId: softSkillsProgramId, program: 'Soft Skills' } }),
          expect.objectContaining({ id: youthIds[2], activeProgram: null }),
        ]));
      } finally {
        for (const id of youthIds) await deleteTestYouth(id);
        for (const fixture of fixtures) await deleteTestProgramCycle(fixture.programId, fixture.cycleId);
      }
    });

    it('should allow staff access', async () => {
      const staff = await seedTestUser({ email: `youth-staff-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staff.userId, 'staff', staff.email);

      const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${staffToken}` } });
      expect(res.statusCode).toBe(200);

      await deleteTestUser(staff.userId);
    });

    it('should reject youth user access (403)', async () => {
      const youth = await seedTestUser({ email: `youth-user-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${youthToken}` } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/permission/i);

      await deleteTestUser(youth.userId);
    });

    it('should reject expired access token (401)', async () => {
      const expiredToken = generateExpiredToken(adminUserId);
      const res = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${expiredToken}` } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/expired/i);
    });

    describe('profile filters', () => {
      let openProgramId: string;
      let current: ProgramCycleKey;
      let past: ProgramCycleKey;
      let open: ProgramCycleKey;
      let otherProgramId: string;
      let sessionId: string;
      const surname = `CycleFilter${randomUUID().replace(/[0-9]/g, digit => String.fromCharCode(97 + Number(digit)))}`;
      const schools: string[] = [];
      const youthIds: string[] = [];
      const youth: Record<string, string> = {};

      beforeAll(async () => {
        const [otherProgram] = await sql<{ id: string }[]>`
          SELECT id FROM programs WHERE enrollment_required = TRUE AND id != ${softSkillsProgramId} LIMIT 1
        `;
        const [openProgram] = await sql<{ id: string }[]>`
          SELECT id FROM programs WHERE enrollment_required = FALSE LIMIT 1
        `;
        openProgramId = openProgram.id;
        const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
          SELECT (CURRENT_DATE - 30)::text AS starts_on,
            (CURRENT_DATE + 30)::text AS ends_on
        `;
        current = await seedTestProgramCycle({ programId: softSkillsProgramId, name: `Current ${randomUUID()}`, ...dates });
        past = await seedTestProgramCycle({
          programId: softSkillsProgramId, name: `Past ${randomUUID()}`, startsOn: '2020-01-01', endsOn: '2020-12-31',
        });
        open = await seedTestProgramCycle({ programId: openProgramId, name: `Open ${randomUUID()}`, ...dates });
        otherProgramId = otherProgram.id;
        await sql`INSERT INTO program_cycle_assignments (program_id, cycle_id)
          VALUES (${otherProgramId}, ${past.cycleId})`;

        for (const name of ['Current', 'Past', 'Both', 'Cross', 'Withdrawn', 'Open', 'Unlinked']) {
          const response = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: name, lastName: surname } });
          expect(response.statusCode).toBe(201);
          youth[name] = response.json().id;
          youthIds.push(response.json().id);
        }
        for (const name of ['East', 'West']) {
          const [school] = await sql<{ id: string }[]>`
            INSERT INTO schools (name) VALUES (${`${name} ${surname}`}) RETURNING id
          `;
          schools.push(school.id);
        }
        await sql`UPDATE youth_profiles SET school_id = ${schools[0]} WHERE user_id IN (${youth.Current}, ${youth.Both})`;
        await sql`UPDATE youth_profiles SET school_id = ${schools[1]} WHERE user_id IN (${youth.Past}, ${youth.Cross})`;

        await sql`
          INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
          VALUES
            (${current.programId}, ${current.cycleId}, ${youth.Current}, '2020-01-01'),
            (${past.programId}, ${past.cycleId}, ${youth.Past}, '2020-01-01'),
            (${current.programId}, ${current.cycleId}, ${youth.Both}, '2020-01-01'),
            (${past.programId}, ${past.cycleId}, ${youth.Both}, '2020-01-01'),
            (${current.programId}, ${current.cycleId}, ${youth.Cross}, '2020-01-01'),
            (${otherProgramId}, ${past.cycleId}, ${youth.Cross}, '2020-01-01')
        `;
        await sql`
          INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
          VALUES (${current.programId}, ${current.cycleId}, ${youth.Withdrawn}, '2020-01-01', '2020-02-01')
        `;
        const [session] = await sql<{ id: string }[]>`
          INSERT INTO program_sessions (program_id, cycle_id, title, date, start_time, end_time)
          VALUES (${open.programId}, ${open.cycleId}, 'Cycle filter attendance', (CURRENT_DATE - 1), TIME '17:00', TIME '18:00') RETURNING id
        `;
        sessionId = session.id;
        await sql`
          INSERT INTO attendance_records (session_id, youth_id, status, created_by)
          VALUES (${sessionId}, ${youth.Open}, 'present', ${adminUserId})
        `;
      });

      afterAll(async () => {
        await sql`DELETE FROM attendance_records WHERE session_id = ${sessionId}`;
        await sql`DELETE FROM program_sessions WHERE id = ${sessionId}`;
        for (const id of youthIds) await deleteTestYouth(id);
        for (const id of schools) await sql`DELETE FROM schools WHERE id = ${id}`;
        await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${otherProgramId} AND cycle_id = ${past.cycleId}`;
        for (const programCycle of [current, past, open]) await deleteTestProgramCycle(programCycle.programId, programCycle.cycleId);
      });

      /**
       * Lists youth matching the supplied query parameters as the test administrator.
       * @param query - Search, filter, or pagination parameters for the request.
       * @example list({ cycleIds: current.cycleId }) // profiles participating in the current cycle
       */
      const list = (query: Record<string, string> = {}) => app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query });

      /**
       * Extracts IDs in a stable order for comparisons that do not depend on list sorting.
       * @param rows - Records returned by the list request.
       * @example ids([{ id: 'b' }, { id: 'a' }]) // ['a', 'b']
       */
      const ids = (rows: Array<{ id: string }>) => rows.map(row => row.id).sort();

      it('filters one cycle and excludes withdrawn and unrelated youth', async () => {
        const response = await list({ cycleIds: current.cycleId });
        expect(response.statusCode).toBe(200);
        expect(ids(response.json())).toEqual([youth.Current, youth.Both, youth.Cross].sort());
      });

      it('matches any selected cycle without returning duplicate youth', async () => {
        const response = await list({ cycleIds: `${current.cycleId},${past.cycleId}` });
        expect(response.statusCode).toBe(200);
        expect(ids(response.json())).toEqual([youth.Current, youth.Past, youth.Both, youth.Cross].sort());
      });

      it('requires program and cycle to match the same program-cycle participation', async () => {
        const response = await list({ programIds: softSkillsProgramId, cycleIds: past.cycleId });
        expect(response.statusCode).toBe(200);
        expect(ids(response.json())).toEqual([youth.Past, youth.Both].sort());
      });

      it('includes open-roster attendance and composes its program and cycle filters', async () => {
        const response = await list({ cycleIds: open.cycleId, programIds: openProgramId });
        expect(response.statusCode).toBe(200);
        expect(ids(response.json())).toEqual([youth.Open]);

        const mismatch = await list({ cycleIds: open.cycleId, programIds: softSkillsProgramId });
        expect(mismatch.statusCode).toBe(200);
        expect(mismatch.json()).toEqual([]);
      });

      it('combines cycle filtering with search for the table', async () => {
        const response = await list({ cycleIds: current.cycleId, search: surname, paginate: 'true', sort: 'firstName' });
        expect(response.statusCode).toBe(200);
        expect(ids(response.json().rows)).toEqual([youth.Both, youth.Cross, youth.Current].sort());
        expect(response.json().nextCursor).toBeNull();
      });

      it('returns an empty list for an unmatched cycle and leaves omitted cycles unrestricted', async () => {
        const missing = await list({ cycleIds: randomUUID() });
        expect(missing.statusCode).toBe(200);
        expect(missing.json()).toEqual([]);

        const unrestricted = await list({ search: surname });
        expect(unrestricted.statusCode).toBe(200);
        expect(ids(unrestricted.json())).toEqual([...youthIds].sort());
      });

      it.each(['cycleIds', 'schoolIds'])('rejects malformed %s and more than 20 selections', async field => {
        for (const value of ['invalid', Array.from({ length: 21 }, () => randomUUID()).join(',')]) {
          const response = await list({ [field]: value });
          expect(response.statusCode).toBe(400);
        }
      });

      it('matches any selected school and leaves schoolless youth visible when omitted', async () => {
        const selected = await list({ search: surname, schoolIds: schools.join(',') });
        expect(selected.statusCode).toBe(200);
        expect(ids(selected.json())).toEqual([youth.Current, youth.Both, youth.Past, youth.Cross].sort());

        const unrestricted = await list({ search: surname });
        expect(unrestricted.statusCode).toBe(200);
        expect(ids(unrestricted.json())).toEqual([...youthIds].sort());

        const missing = await list({ schoolIds: randomUUID() });
        expect(missing.statusCode).toBe(200);
        expect(missing.json()).toEqual([]);
      });

      it('combines school, program, cycle, and search before paginating', async () => {
        const extraYouth = await sql<{ id: string }[]>`
          INSERT INTO users (first_name, last_name, role_id)
          SELECT 'School page', ${surname}, role.id
          FROM user_roles role
          CROSS JOIN generate_series(1, 49)
          WHERE role.name = 'youth'
          RETURNING id
        `;
        const extraIds = extraYouth.map(row => row.id);
        try {
          await sql`
            INSERT INTO youth_profiles (user_id, school_id)
            SELECT id, ${schools[0]}
            FROM users
            WHERE id = ANY(${sql.array(extraIds)}::uuid[])
          `;
          await sql`
            INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
            SELECT ${current.programId}, ${current.cycleId}, id, DATE '2020-01-01'
            FROM users
            WHERE id = ANY(${sql.array(extraIds)}::uuid[])
          `;
          const query = {
            schoolIds: schools[0], programIds: current.programId, cycleIds: current.cycleId,
            search: surname, paginate: 'true', sort: 'firstName',
          };
          const first = await list(query);
          expect(first.statusCode).toBe(200);
          expect(first.json().rows).toHaveLength(50);
          expect(first.json().nextCursor).toEqual(expect.any(String));

          const next = await list({ ...query, cursor: first.json().nextCursor });
          expect(next.statusCode).toBe(200);
          expect(next.json().rows).toHaveLength(1);
          expect(next.json().nextCursor).toBeNull();
          expect(ids([...first.json().rows, ...next.json().rows])).toEqual([youth.Both, youth.Current, ...extraIds].sort());
        } finally {
          for (const id of extraIds) await deleteTestYouth(id);
        }
      });

      it('preserves planned participation in program and cycle filters', async () => {
        const created = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Planned', lastName: surname } });
        expect(created.statusCode).toBe(201);
        try {
          await sql`
            INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
            VALUES (${current.programId}, ${current.cycleId}, ${created.json().id}, CURRENT_DATE + 1)
          `;

          const query = { cycleIds: current.cycleId, programIds: softSkillsProgramId, search: `Planned ${surname}` };
          const response = await list(query);
          expect(response.statusCode).toBe(200);
          expect(ids(response.json())).toEqual([created.json().id]);
        } finally {
          await deleteTestYouth(created.json().id);
        }
      });
    });
  });

  // POST /api/youth (Create)

  describe('POST /api/youth — create', () => {
    const createdIds: string[] = [];

    afterAll(async () => {
      for (const id of createdIds) {
        await deleteTestYouth(id);
      }
    });

    it('should require authentication', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', payload: baseYouth });
      expect(res.statusCode).toBe(401);
    });

    it('should create youth with required fields only (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: baseYouth });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      expect(res.json()).not.toHaveProperty('age');
      expect(res.json()).not.toHaveProperty('status');
      expect(res.json()).not.toHaveProperty('gradeLevel');
      expect(res.json()).not.toHaveProperty('ageGroup');
      createdIds.push(res.json().id);

      const direct = await app.inject({ method: 'GET', url: `/api/youth?id=${res.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(direct.statusCode).toBe(200);
      expect(direct.json()).toEqual(res.json());

      const listed = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { search: baseYouth.firstName } });
      expect(listed.statusCode).toBe(200);
      expect(listed.json().find((youth: { id: string }) => youth.id === res.json().id)).toEqual(res.json());
    });

    it('should create youth and support later enrollment (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          firstName: 'Jordan',
          dateOfBirth: '2012-06-15',
        } });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      expect(res.json().activeProgram).toBeNull();
      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES (
          ${softSkillsProgramId}, ${softSkillsCycleId},
          ${res.json().id},
          CURRENT_DATE
        )
      `;
      createdIds.push(res.json().id);
    });

    it('should create and invite a youth account when email is provided', async () => {
      const email = `new-youth-account-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Invited', email } });

      expect(res.statusCode).toBe(201);
      expect(res.json().account).toEqual({ email, status: 'invited' });
      createdIds.push(res.json().id);
    });

    it('should create youth with addresses (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          firstName: 'Alex',
          addresses: [
            { address: '123 Main St' },
          ],
        } });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      createdIds.push(res.json().id);
    });

    it('should create youth with contacts (201)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          firstName: 'Morgan',
          contacts: [
            { phoneNumber: '4165551234', type: 'parent' },
          ],
        } });
      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      createdIds.push(res.json().id);
    });

    it('should allow staff to create youth (201)', async () => {
      const staff = await seedTestUser({ email: `youth-create-staff-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staff.userId, 'staff', staff.email);

      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${staffToken}` }, payload: { ...baseYouth, firstName: 'StaffCreated' } });
      expect(res.statusCode).toBe(201);
      createdIds.push(res.json().id);

      await deleteTestUser(staff.userId);
    });

    it('should reject missing firstName (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: undefined } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject missing lastName (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, lastName: undefined } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject an invalid login email (400)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, email: 'not-an-email' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject youth user from creating (403)', async () => {
      const youth = await seedTestUser({ email: `youth-create-block-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youth.userId, 'youth', youth.email);

      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${youthToken}` }, payload: baseYouth });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youth.userId);
    });
  });

  // GET /api/youth?id=uuid

  describe('GET /api/youth?id=uuid', () => {
    let youthId: string;

    beforeAll(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'GetById' } });
      youthId = res.json().id;
    });

    afterAll(async () => {
      await deleteTestYouth(youthId);
    });

    it('should return single youth profile by id (200)', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBe(youthId);
      expect(res.json().firstName).toBe('GetById');
      expect(res.json()).not.toHaveProperty('lastAttendedOn');
    });

    it('should reject a nonexistent required profile (404)', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/youth?id=00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` } });
      expect(res.statusCode).toBe(404);
      expect(res.json().error).toBe('Youth profile not found');
    });
  });

  // PUT /api/youth/:id

  describe('PUT /api/youth/:id', () => {
    let youthId: string;

    beforeEach(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Original' } });
      youthId = res.json().id;
    });

    afterEach(async () => {
      await deleteTestYouth(youthId);
    });

    it('should update an existing youth profile (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Updated', lastName: 'Name' } });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().id).toBe(youthId);

      // Verify the change persisted
      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().firstName).toBe('Updated');
    });

    it('should add addresses on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          addresses: [
            { address: '456 Oak Ave' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().addresses).toHaveLength(1);
      expect(getRes.json().addresses[0]).toEqual(expect.objectContaining({
        address: '456 Oak Ave',
      }));
    });

    it('should add contacts on update (200)', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          contacts: [
            { phoneNumber: '4165559999', type: 'guardian' },
          ],
        } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().contacts).toHaveLength(1);
      expect(getRes.json().contacts[0]).toEqual(expect.objectContaining({
        phoneNumber: '4165559999',
        type: 'guardian',
      }));
    });

    it('should remove addresses when synced with empty array (200)', async () => {
      // First add an address
      await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          ...baseYouth,
          addresses: [{ address: '789 Elm St' }],
        } });

      // Then sync with empty — should clear addresses
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, addresses: [] } });
      expect(updateRes.statusCode).toBe(200);

      const getRes = await app.inject({ method: 'GET', url: `/api/youth?id=${youthId}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(getRes.json().addresses).toBeNull();
    });

    it('records one canonical audit row per save', async () => {
      const updateRes = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Audited' } });
      expect(updateRes.statusCode).toBe(200);

      const audits = await sql<{ tableName: string; action: string; oldFirstName: string; newData: Record<string, unknown> }[]>`
        SELECT table_name, action, old_data->>'firstName' AS old_first_name, new_data
        FROM audit_log
        WHERE record_id = ${youthId} AND table_name IN ('users', 'youth_profiles')
        ORDER BY created_at DESC
      `;
      expect(audits.map(({ tableName, action }) => ({ tableName, action }))).toEqual([
        { tableName: 'youth_profiles', action: 'UPDATE' },
        { tableName: 'youth_profiles', action: 'INSERT' },
      ]);
      expect(audits[0].oldFirstName).toBe('Original');
      expect(audits[0].newData).toEqual(updateRes.json());
    });

    it('rejects a create request that names an existing youth', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, id: youthId } });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Youth profile notes', () => {
    let youthId: string;
    beforeAll(async () => {
      const res = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Notes' } });
      youthId = res.json().id;
    });
    afterAll(async () => { await deleteTestYouth(youthId); });

    it('requires authentication and profile permissions', async () => {
      const unauthenticated = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes` });
      expect(unauthenticated.statusCode).toBe(401);

      const youthUser = await seedTestUser({ email: `profile-notes-youth-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youthUser.userId, 'youth', youthUser.email);
      const forbidden = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${youthToken}` } });
      expect(forbidden.statusCode).toBe(403);
      await deleteTestUser(youthUser.userId);
    });

    it('rejects invalid note input', async () => {
      const invalidCategory = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'private', details: 'Test' } });
      expect(invalidCategory.statusCode).toBe(400);

      const emptyNote = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: '   ' } });
      expect(emptyNote.statusCode).toBe(400);
    });

    it('does not allow a note id to be used through another youth profile', async () => {
      const otherYouth = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'OtherNotes' } });
      const created = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: 'Scoped note' } });

      const update = await app.inject({ method: 'PUT', url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { category: 'general', details: 'Moved note' } });
      expect(update.statusCode).toBe(404);

      const remove = await app.inject({ method: 'DELETE', url: `/api/youth/${otherYouth.json().id}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(remove.statusCode).toBe(404);

      await sql`DELETE FROM youth_profile_notes WHERE id = ${created.json().id}`;
      await deleteTestYouth(otherYouth.json().id);
    });

    it('creates, lists, updates, and deletes typed notes', async () => {
      const created = await app.inject({ method: 'POST', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
        category: 'health', details: 'Avoid peanuts',
      } });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toEqual(expect.objectContaining({ youthId, category: 'health', details: 'Avoid peanuts' }));

      const listed = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(listed.json()).toHaveLength(1);

      const updated = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
        category: 'preference', details: 'Prefers apples',
      } });
      expect(updated.json()).toEqual(expect.objectContaining({ category: 'preference', details: 'Prefers apples' }));

      const deleted = await app.inject({ method: 'DELETE', url: `/api/youth/${youthId}/notes/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(deleted.statusCode).toBe(200);
      const empty = await app.inject({ method: 'GET', url: `/api/youth/${youthId}/notes`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(empty.json()).toEqual([]);
    });
  });

});
