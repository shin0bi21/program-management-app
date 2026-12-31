import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../../common/test/db.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { getProgramOverview } from './programDashboard.service.ts';

interface CycleDates {
  past: string;
  start: string;
  laterStart: string;
  yesterday: string;
  today: string;
  end: string;
  upcoming: string;
}

describe('getProgramOverview', () => {
  let user: SessionUser;
  let youthId: string;
  let programId: string;
  let dates: CycleDates;
  let cycleIds: string[] = [];

  beforeAll(async () => {
    const account = await seedTestUser({ role: 'admin' });
    user = {
      userId: account.userId, email: account.email, role: account.role,
      permissions: ['read:programs', 'read:attendance'],
    };
    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;

    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Overview ${crypto.randomUUID()}`}) RETURNING id
    `;
    if (!program) throw new Error('Expected seeded program');
    programId = program.id;

    const [seededDates] = await sql<CycleDates[]>`
      SELECT
        CURRENT_DATE - 60 AS past,
        CURRENT_DATE - 30 AS start,
        CURRENT_DATE - 10 AS later_start,
        CURRENT_DATE - 1 AS yesterday,
        CURRENT_DATE AS today,
        CURRENT_DATE + 30 AS end,
        CURRENT_DATE + 40 AS upcoming
    `;
    if (!seededDates) throw new Error('Expected cycle dates');
    dates = seededDates;
  });

  afterEach(async () => {
    await sql`DELETE FROM attendance_records WHERE youth_id = ${youthId}`;
    await sql`DELETE FROM program_sessions WHERE program_id = ${programId}`;
    await sql`DELETE FROM program_enrollments WHERE program_id = ${programId}`;
    for (const cycleId of cycleIds) await deleteTestProgramCycle(programId, cycleId);
    cycleIds = [];
  });

  afterAll(async () => {
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(youthId);
    await deleteTestUser(user.userId);
  });

  it('has no current cycle when only past and upcoming cycles exist', async () => {
    await seedCycle(dates.past, dates.yesterday);
    await seedCycle(dates.upcoming, dates.upcoming);

    expect(await getProgramOverview(user, programId)).toEqual({ currentCycle: null });
  });

  it('uses the active cycle that started last', async () => {
    await seedCycle(dates.start, dates.end);
    const latest = await seedCycle(dates.laterStart, dates.end);

    const { currentCycle } = await getProgramOverview(user, programId);

    expect(currentCycle).toMatchObject({ programId, cycleId: latest, status: 'active' });
  });

  it('counts enrolled youth and averages only finished, uncancelled sessions in the cycle', async () => {
    const cycleId = await seedCycle(dates.start, dates.end);
    await sql`
      INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
      VALUES (${programId}, ${cycleId}, ${youthId}, ${dates.start})
    `;
    await seedAttendance(dates.yesterday, 'present');
    await seedAttendance(dates.yesterday, 'late');
    await seedAttendance(dates.yesterday, 'excused');
    await seedAttendance(dates.yesterday, 'absent', true);
    await seedAttendance(dates.today, 'absent');
    await seedAttendance(dates.past, 'absent');

    const { currentCycle } = await getProgramOverview(user, programId);

    expect(currentCycle).toMatchObject({ cycleId, enrolledCount: 1, averageAttendance: 66.7 });
  });

  it('has no average before any attendance is marked', async () => {
    await seedCycle(dates.start, dates.end);

    const { currentCycle } = await getProgramOverview(user, programId);

    expect(currentCycle).toMatchObject({ enrolledCount: 0, averageAttendance: null });
  });

  it('leaves the average out for users who cannot read attendance', async () => {
    const cycleId = await seedCycle(dates.start, dates.end);
    await seedAttendance(dates.yesterday, 'present');

    const { currentCycle } = await getProgramOverview({ ...user, permissions: ['read:programs'] }, programId);

    expect(currentCycle).toMatchObject({ cycleId, averageAttendance: null });
  });

  /** Assigns a new cycle to the program and returns its ID. */
  async function seedCycle(startsOn: string, endsOn: string) {
    const { cycleId } = await seedTestProgramCycle({ programId, startsOn, endsOn });
    cycleIds.push(cycleId);
    return cycleId;
  }

  /** Marks the youth in a new session on the given date. */
  async function seedAttendance(date: string, status: string, cancelled = false) {
    const [session] = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, title, date, start_time, end_time, cancelled_at)
      VALUES (${programId}, ${crypto.randomUUID()}, ${date}, TIME '10:00', TIME '11:00', ${cancelled ? sql`NOW()` : null})
      RETURNING id
    `;
    if (!session) throw new Error('Expected seeded session');
    await sql`INSERT INTO attendance_records (session_id, youth_id, status) VALUES (${session.id}, ${youthId}, ${status})`;
  }
});
