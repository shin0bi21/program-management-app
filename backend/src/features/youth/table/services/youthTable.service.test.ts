import { randomUUID } from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, sql } from '../../../../common/test/db.ts';
import type { ProgramCycleKey } from '../../../programming/programs/common/contracts/programCycle.schemas.ts';
import type { YouthTableQuery } from '../contracts/youthTable.schemas.ts';
import { getYouthTableData } from './youthTable.service.ts';

const baseQuery: YouthTableQuery = {
  search: '',
  programIds: [],
  cycleIds: [],
  schoolIds: [],
  sort: 'firstName',
  direction: 'asc',
};

describe('getYouthTableData projection', () => {
  it('projects only eligible active enrolled programs', async () => {
    const surname = `ProgramSort${randomUUID()}`;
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
    const [softSkillsProgram] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE title = 'Soft Skills'
    `;
    if (!today || !openProgram || !jobProgram || !softSkillsProgram) throw new Error('Expected seeded programs and date');
    const youth = await seedYouth(surname, ['First', 'Second', 'Third']);
    const [firstId, secondId, thirdId] = [youth.First!, youth.Second!, youth.Third!];
    const youthIds = [firstId, secondId, thirdId];

    try {
      for (const [programId, name, startsOn, endsOn] of [
        [jobProgram.id, 'Zulu current', today.date, today.date],
        [softSkillsProgram.id, 'Alpha current', today.date, today.date],
        [softSkillsProgram.id, 'Alpha completed', '2000-01-01', '2000-12-31'],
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
        const targetYouthId = youthIds[youthIndex];
        if (!fixture || !targetYouthId) throw new Error('Expected fixture and youth');
        await sql`
          INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
          VALUES (${fixture.programId}, ${fixture.cycleId}, ${targetYouthId},
            '2000-01-01', ${withdrawn ? '2000-06-01' : null})
        `;
      }

      const { rows } = await getYouthTableData({ ...baseQuery, search: surname });

      expect(rows).toHaveLength(3);
      expect(rows).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: youth.First, activeProgram: { programId: jobProgram.id, program: 'Job Readiness' } }),
        expect.objectContaining({ id: youth.Second, activeProgram: { programId: softSkillsProgram.id, program: 'Soft Skills' } }),
        expect.objectContaining({ id: youth.Third, activeProgram: null }),
      ]));
    } finally {
      await deleteYouth(youthIds);
      for (const fixture of fixtures) await deleteTestProgramCycle(fixture.programId, fixture.cycleId);
    }
  });
});

describe('getYouthTableData filters', () => {
  let softSkillsProgramId: string;
  let openProgramId: string;
  let otherProgramId: string;
  let current: ProgramCycleKey;
  let past: ProgramCycleKey;
  let open: ProgramCycleKey;
  let sessionId: string;
  let youth: Record<string, string>;
  const surname = `CycleFilter${randomUUID()}`;
  const schools: string[] = [];

  beforeAll(async () => {
    const [softSkillsProgram] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE title = 'Soft Skills'
    `;
    if (!softSkillsProgram) throw new Error('Soft Skills program missing');
    softSkillsProgramId = softSkillsProgram.id;
    const [otherProgram] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE enrollment_required = TRUE AND id != ${softSkillsProgramId} LIMIT 1
    `;
    if (!otherProgram) throw new Error('Other program missing');
    otherProgramId = otherProgram.id;
    const [openProgram] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE enrollment_required = FALSE LIMIT 1
    `;
    if (!openProgram) throw new Error('Open program missing');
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
    await sql`INSERT INTO program_cycle_assignments (program_id, cycle_id)
      VALUES (${otherProgramId}, ${past.cycleId})`;

    youth = await seedYouth(surname, ['Current', 'Past', 'Both', 'Cross', 'Withdrawn', 'Open', 'Unlinked']);
    for (const name of ['East', 'West']) {
      const [school] = await sql<{ id: string }[]>`
        INSERT INTO schools (name) VALUES (${`${name} ${surname}`}) RETURNING id
      `;
      if (!school) throw new Error('Failed to seed school');
      schools.push(school.id);
    }
    const [eastSchool, westSchool] = schools;
    if (!eastSchool || !westSchool) throw new Error('Expected two seeded schools');
    await sql`UPDATE youth_profiles SET school_id = ${eastSchool} WHERE user_id IN (${youth.Current!}, ${youth.Both!})`;
    await sql`UPDATE youth_profiles SET school_id = ${westSchool} WHERE user_id IN (${youth.Past!}, ${youth.Cross!})`;

    await sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
      VALUES
        (${current.programId}, ${current.cycleId}, ${youth.Current!}, '2020-01-01'),
        (${past.programId}, ${past.cycleId}, ${youth.Past!}, '2020-01-01'),
        (${current.programId}, ${current.cycleId}, ${youth.Both!}, '2020-01-01'),
        (${past.programId}, ${past.cycleId}, ${youth.Both!}, '2020-01-01'),
        (${current.programId}, ${current.cycleId}, ${youth.Cross!}, '2020-01-01'),
        (${otherProgramId}, ${past.cycleId}, ${youth.Cross!}, '2020-01-01')
    `;
    await sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on, withdrawn_on)
      VALUES (${current.programId}, ${current.cycleId}, ${youth.Withdrawn!}, '2020-01-01', '2020-02-01')
    `;
    const [session] = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, title, date, start_time, end_time)
      VALUES (${open.programId}, 'Cycle filter attendance', (CURRENT_DATE - 1), TIME '17:00', TIME '18:00') RETURNING id
    `;
    if (!session) throw new Error('Failed to seed session');
    sessionId = session.id;
    await sql`
      INSERT INTO attendance_records (session_id, youth_id, status)
      VALUES (${sessionId}, ${youth.Open!}, 'present')
    `;
  });

  afterAll(async () => {
    await sql`DELETE FROM attendance_records WHERE session_id = ${sessionId}`;
    await sql`DELETE FROM program_sessions WHERE id = ${sessionId}`;
    await deleteYouth(Object.values(youth));
    for (const id of schools) await sql`DELETE FROM schools WHERE id = ${id}`;
    await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${otherProgramId} AND cycle_id = ${past.cycleId}`;
    for (const programCycle of [current, past, open]) await deleteTestProgramCycle(programCycle.programId, programCycle.cycleId);
  });

  it('filters one cycle and excludes withdrawn and unrelated youth', async () => {
    const { rows } = await getYouthTableData({ ...baseQuery, cycleIds: [current.cycleId] });
    expect(ids(rows)).toEqual([youth.Current, youth.Both, youth.Cross, youth.Open].sort());
  });

  it('matches any selected cycle without returning duplicate youth', async () => {
    const { rows } = await getYouthTableData({ ...baseQuery, cycleIds: [current.cycleId, past.cycleId] });
    expect(ids(rows)).toEqual([youth.Current, youth.Past, youth.Both, youth.Cross, youth.Open].sort());
  });

  it('requires program and cycle to match the same program-cycle participation', async () => {
    const { rows } = await getYouthTableData({ ...baseQuery, programIds: [softSkillsProgramId], cycleIds: [past.cycleId] });
    expect(ids(rows)).toEqual([youth.Past, youth.Both].sort());
  });

  it('includes open-roster attendance and composes its program and cycle filters', async () => {
    const { rows } = await getYouthTableData({ ...baseQuery, cycleIds: [open.cycleId], programIds: [openProgramId] });
    expect(ids(rows)).toEqual([youth.Open]);

    const mismatch = await getYouthTableData({ ...baseQuery, cycleIds: [open.cycleId], programIds: [softSkillsProgramId] });
    expect(mismatch.rows).toEqual([]);
  });

  it('returns an empty list for an unmatched cycle', async () => {
    const { rows } = await getYouthTableData({ ...baseQuery, cycleIds: [randomUUID()] });
    expect(rows).toEqual([]);
  });

  it('matches any selected school and leaves schoolless youth visible when omitted', async () => {
    const selected = await getYouthTableData({ ...baseQuery, search: surname, schoolIds: schools });
    expect(ids(selected.rows)).toEqual([youth.Current, youth.Both, youth.Past, youth.Cross].sort());

    const unrestricted = await getYouthTableData({ ...baseQuery, search: surname });
    expect(ids(unrestricted.rows)).toEqual(Object.values(youth).sort());

    const missing = await getYouthTableData({ ...baseQuery, schoolIds: [randomUUID()] });
    expect(missing.rows).toEqual([]);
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
    const [eastSchool] = schools;
    if (!eastSchool) throw new Error('Expected east school');
    try {
      await sql`
        INSERT INTO youth_profiles (user_id, school_id)
        SELECT id, ${eastSchool}
        FROM users
        WHERE id = ANY(${sql.array(extraIds)}::uuid[])
      `;
      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        SELECT ${current.programId}, ${current.cycleId}, id, DATE '2020-01-01'
        FROM users
        WHERE id = ANY(${sql.array(extraIds)}::uuid[])
      `;
      const query: YouthTableQuery = {
        ...baseQuery, schoolIds: [eastSchool], programIds: [current.programId], cycleIds: [current.cycleId], search: surname,
      };

      const first = await getYouthTableData(query);
      expect(first.rows).toHaveLength(50);
      expect(first.nextCursor).toEqual(expect.any(String));

      const next = await getYouthTableData({ ...query, cursor: first.nextCursor ?? undefined });
      expect(next.rows).toHaveLength(1);
      expect(next.nextCursor).toBeNull();
      expect(ids([...first.rows, ...next.rows])).toEqual([youth.Both, youth.Current, ...extraIds].sort());
    } finally {
      await deleteYouth(extraIds);
    }
  });

  it('preserves planned participation in program and cycle filters', async () => {
    const { Planned: plannedId } = await seedYouth(surname, ['Planned']);
    if (!plannedId) throw new Error('Expected planned youth');
    try {
      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES (${current.programId}, ${current.cycleId}, ${plannedId}, CURRENT_DATE + 1)
      `;

      const { rows } = await getYouthTableData({
        ...baseQuery, cycleIds: [current.cycleId], programIds: [softSkillsProgramId], search: `Planned ${surname}`,
      });
      expect(ids(rows)).toEqual([plannedId]);
    } finally {
      await deleteYouth([plannedId]);
    }
  });
});

/**
 * Creates youth profiles that share a last name, so searching for it isolates a suite's rows.
 * @param lastName - Last name given to every created youth.
 * @param firstNames - Distinct first names; each creates one youth.
 * @returns Youth IDs keyed by first name.
 * @example await seedYouth('CycleFilter…', ['Current', 'Past']) // { Current: '…', Past: '…' }
 */
async function seedYouth(lastName: string, firstNames: string[]): Promise<Record<string, string>> {
  const users = await sql<{ id: string; firstName: string }[]>`
    INSERT INTO users (first_name, last_name, role_id)
    SELECT seeded.first_name, ${lastName}, role.id
    FROM user_roles role
    CROSS JOIN UNNEST(${sql.array(firstNames)}::text[]) AS seeded(first_name)
    WHERE role.name = 'youth'
    RETURNING id, first_name
  `;
  await sql`
    INSERT INTO youth_profiles (user_id)
    SELECT UNNEST(${sql.array(users.map(user => user.id))}::uuid[])
  `;
  return Object.fromEntries(users.map(user => [user.firstName, user.id]));
}

/**
 * Removes seeded youth after the enrollments that would block deleting their profiles.
 * @param youthIds - Youth created by this suite.
 * @example await deleteYouth([youthId])
 */
async function deleteYouth(youthIds: string[]) {
  await sql`DELETE FROM program_enrollments WHERE youth_id = ANY(${sql.array(youthIds)}::uuid[])`;
  for (const id of youthIds) await deleteTestUser(id);
}

/**
 * Lists row IDs in a stable order for comparisons that do not depend on list sorting.
 * @param rows - Rows returned by the table read.
 * @example ids([{ id: 'b' }, { id: 'a' }]) // ['a', 'b']
 */
function ids(rows: Array<{ id: string }>) {
  return rows.map(row => row.id).sort();
}
