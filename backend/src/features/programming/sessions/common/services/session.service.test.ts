import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { NotFoundError } from '../../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import {
  deleteTestProgramCycle,
  deleteTestUser,
  seedTestProgramCycle,
  seedTestUser,
  sql,
} from '../../../../../common/test/db.ts';
import { sessionTypeSchema } from '../../../../../common/contracts/validation/programming.ts';
import { sessionStatusSchema, type Session } from '../contracts/session.schemas.ts';
import { buildSessionFilters, deleteSession, getSessionReferenceData, getSessionRows, setSession } from './session.service.ts';

interface ScheduleDates {
  past: string;
  today: string;
  start: string;
  edit: string;
  nextCycle: string;
  outside: string;
}

const firstId = '00000000-0000-4000-8000-000000000011';
const secondId = '00000000-0000-4000-8000-000000000012';
const excludedId = '00000000-0000-4000-8000-000000000013';

describe('setSession', () => {
  let user: AccessTokenPayload;
  let programId: string;
  let cycleId: string;
  let nextCycleId: string;
  let dates: ScheduleDates;

  beforeAll(async () => {
    const account = await seedTestUser({ role: 'admin' });
    user = {
      userId: account.userId, email: account.email, role: account.role,
      permissions: ['write:sessions'], tokenType: 'access', jti: crypto.randomUUID(), iat: 0, exp: 1,
    };
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, default_day_of_week, default_start_time, default_end_time)
      VALUES (${`Session saves ${crypto.randomUUID()}`}, 'tuesday', '17:30', '19:30')
      RETURNING id
    `;
    if (!program) throw new Error('Expected seeded program');
    programId = program.id;
    const [seededDates] = await sql<ScheduleDates[]>`
      SELECT CURRENT_DATE - 1 AS past, CURRENT_DATE AS today, CURRENT_DATE + 1 AS start,
        CURRENT_DATE + 8 AS edit, CURRENT_DATE + 21 AS next_cycle, CURRENT_DATE + 35 AS outside
    `;
    if (!seededDates) throw new Error('Expected schedule dates');
    dates = seededDates;
    const firstCycle = await seedTestProgramCycle({ programId, startsOn: dates.past, endsOn: dates.edit });
    const secondCycle = await seedTestProgramCycle({ programId, startsOn: dates.nextCycle, endsOn: dates.nextCycle });
    cycleId = firstCycle.cycleId;
    nextCycleId = secondCycle.cycleId;
  });

  afterEach(async () => {
    await sql`DELETE FROM time_entries WHERE program_id = ${programId}`;
    await sql`
      DELETE FROM session_notes WHERE session_id IN (SELECT id FROM program_sessions WHERE program_id = ${programId})
    `;
    await sql`DELETE FROM program_sessions WHERE program_id = ${programId}`;
  });

  afterAll(async () => {
    await deleteTestProgramCycle(programId, nextCycleId);
    await deleteTestProgramCycle(programId, cycleId);
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(user.userId);
  });

  it('uses the schedule defaults offered by reference data when date and times are omitted', async () => {
    const [defaultDate] = await sql<{ date: string }[]>`
      SELECT CURRENT_DATE + distance AS date
      FROM generate_series(0, 7) AS distances(distance)
      WHERE EXTRACT(DOW FROM CURRENT_DATE + distance) = 2
        AND (distance > 0 OR LOCALTIME < TIME '17:30')
      ORDER BY distance
      LIMIT 1
    `;
    if (!defaultDate) throw new Error('Failed to compute default session date');
    const { programs } = await getSessionReferenceData(user);
    const session = await setSession({ programId, sessionType: 'Regular', title: 'Scheduled workshop' }, user);

    expect(programs.find(program => program.id === programId)).toMatchObject({ nextSessionDate: defaultDate.date });
    expect(session).toMatchObject({
      programId, cycleId, date: defaultDate.date, startTime: '17:30', endTime: '19:30',
    });
    await expect(setSession({
      programId, sessionType: 'Regular', title: 'Invalid schedule', startTime: '20:00',
    }, user)).rejects.toThrow('End time must be after start time');
  });

  it('requires an explicit schedule when a youth program has no defaults', async () => {
    await sql`
      UPDATE programs
      SET default_day_of_week = NULL, default_start_time = NULL, default_end_time = NULL
      WHERE id = ${programId}
    `;
    try {
      const input = { programId, sessionType: 'Regular' as const, title: 'Workshop', date: dates.start };
      await expect(setSession(input, user)).rejects.toThrow('Enter a session date, start time, and end time');
      await expect(setSession({ ...input, startTime: '10:00', endTime: '12:00' }, user))
        .resolves.toMatchObject({ programId, date: dates.start, startTime: '10:00', endTime: '12:00' });
    } finally {
      await sql`
        UPDATE programs
        SET default_day_of_week = 'tuesday', default_start_time = '17:30', default_end_time = '19:30'
        WHERE id = ${programId}
      `;
    }
  });

  it('preserves the latest full edit when saving a date change', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Original', date: dates.start }, user);
    await setSession({
      sessionType: 'Guest Speaker', title: 'Latest title', description: 'Latest description',
      date: dates.edit, startTime: '02:30', endTime: '04:00',
    }, user, id);

    const session = await setSession({ date: dates.nextCycle }, user, id);

    expect(session).toMatchObject({
      id, programId, date: dates.nextCycle,
      title: 'Latest title', description: 'Latest description', sessionType: 'Guest Speaker',
      startTime: '02:30', endTime: '04:00',
    });
  });

  it('replaces session details and clears nullable description when omitted or null', async () => {
    const created = await setSession({
      programId, sessionType: 'Regular', title: 'Original', date: dates.start, description: 'Keep this description',
    }, user);
    const edited = await setSession({
      sessionType: created.sessionType, title: 'Updated', date: created.date,
      startTime: created.startTime, endTime: created.endTime, description: created.description,
    }, user, created.id);

    expect(edited).toMatchObject({
      sessionType: created.sessionType, title: 'Updated', date: created.date,
      startTime: created.startTime, endTime: created.endTime, description: 'Keep this description',
    });

    const cleared = await setSession({
      sessionType: created.sessionType, title: 'Updated', date: created.date,
      startTime: created.startTime, endTime: created.endTime, description: null,
    }, user, created.id);
    expect(cleared.description).toBeNull();
  });

  it('creates sessions outside cycles and uses the same destination date for edits and moves', async () => {
    const input = { programId, sessionType: 'Regular', title: 'Workshop' } as const;
    const { id } = await setSession({ ...input, date: dates.outside }, user);
    await expect(setSession({ ...input, date: dates.outside }, user))
      .rejects.toThrow('A session with this title, date, and start time in this program already exists');

    await expect(setSession({
      sessionType: 'Regular', title: 'Edited workshop', date: dates.nextCycle, startTime: '17:30', endTime: '19:30',
    }, user, id)).resolves.toMatchObject({ date: dates.nextCycle, cycleId: nextCycleId });
    await expect(setSession({ date: dates.outside }, user, id))
      .resolves.toMatchObject({ date: dates.outside, cycleId: null, title: 'Edited workshop' });
  });

  it('reschedules sessions across dates and preserves cancellation', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    await expect(setSession({ date: dates.today }, user, id)).resolves.toMatchObject({ date: dates.today });
    await expect(setSession({ date: dates.edit }, user, id)).resolves.toMatchObject({ date: dates.edit });

    await sql`UPDATE program_sessions SET cancelled_at = NOW() WHERE id = ${id}`;
    await expect(setSession({ date: dates.past }, user, id)).resolves.toMatchObject({
      id, date: dates.past, status: 'cancelled', cancelledAt: expect.any(String),
    });
  });

  it('preserves recorded activity when a session moves to a different cycle', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    await sql`
      INSERT INTO session_notes (session_id, category, details)
      VALUES (${id}, 'general', 'Planning note')
    `;

    await expect(setSession({ date: dates.nextCycle }, user, id)).resolves.toMatchObject({ cycleId: nextCycleId, date: dates.nextCycle });
    expect(await sql`SELECT details FROM session_notes WHERE session_id = ${id}`).toEqual([{ details: 'Planning note' }]);
  });

  it('keeps logged Session hours when the session is moved and deleted', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    await sql`
      INSERT INTO program_has_categories (program_id, category_id)
      VALUES (${programId}, 'session')
      ON CONFLICT DO NOTHING
    `;
    await sql`
      INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
      VALUES (${user.userId}, ${programId}, 'session', ${dates.start}, 1.5, 'Delivery')
    `;

    await setSession({ date: dates.outside }, user, id);
    await deleteSession(id, user);

    const entries = await sql`
      SELECT staff_id, program_id, category, date, hours::double precision, note
      FROM time_entries
      WHERE program_id = ${programId}
    `;
    expect(entries).toEqual([
      { staffId: user.userId, programId, category: 'session', date: dates.start, hours: 1.5, note: 'Delivery' },
    ]);
  });

  it('requires an existing record for a save, move, or delete with a session ID', async () => {
    await expect(setSession({
      sessionType: 'Regular', title: 'Missing', date: dates.edit, startTime: '17:30', endTime: '19:30',
    }, user, crypto.randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    await expect(setSession({ date: dates.edit }, user, crypto.randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    await expect(deleteSession(crypto.randomUUID(), user)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('enforces whole-minute ordering at the database boundary', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);

    await expect(sql`UPDATE program_sessions SET end_time = start_time WHERE id = ${id}`)
      .rejects.toMatchObject({ code: '23514' });
    await expect(sql`UPDATE program_sessions SET start_time = start_time + INTERVAL '1 second' WHERE id = ${id}`)
      .rejects.toMatchObject({ code: '23514' });
  });
});

describe('getSessionReferenceData', () => {
  it('lists only assigned programs, every session type alphabetically, and every session status', async () => {
    const account = await seedTestUser({ role: 'staff' });
    const staff: AccessTokenPayload = {
      userId: account.userId, email: account.email, role: account.role,
      permissions: ['read:sessions'], tokenType: 'access', jti: crypto.randomUUID(), iat: 0, exp: 1,
    };
    const [assigned] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Assigned ${crypto.randomUUID()}`}) RETURNING id
    `;
    const [unassigned] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Unassigned ${crypto.randomUUID()}`}) RETURNING id
    `;
    if (!assigned || !unassigned) throw new Error('Failed to seed programs');
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staff.userId}, ${assigned.id})`;

    try {
      const { programs, sessionTypes, statuses } = await getSessionReferenceData(staff);

      expect(programs).toMatchObject([{ id: assigned.id, nextSessionDate: null }]);
      expect(sessionTypes.map(type => type.id)).toEqual([...sessionTypeSchema.options].sort());
      expect(statuses.map(status => status.id)).toEqual(sessionStatusSchema.options);
    } finally {
      await sql`DELETE FROM user_program_assignments WHERE user_id = ${staff.userId}`;
      await sql`DELETE FROM programs WHERE id IN ${sql([assigned.id, unassigned.id])}`;
      await deleteTestUser(staff.userId);
    }
  });
});

describe('buildSessionFilters', () => {
  it('leaves the source rows unrestricted when IDs are omitted', async () => {
    const rows = await buildSessionFilters(sessionRows(), {});

    expect(rows.map(row => row.id).sort()).toEqual([firstId, secondId]);
  });

  it('matches no rows for an explicitly empty ID filter', async () => {
    const rows = await buildSessionFilters(sessionRows(), { ids: [] });

    expect(rows).toEqual([]);
  });

  it('intersects IDs with other filters and cannot introduce rows absent from the source', async () => {
    const rows = await buildSessionFilters(sessionRows(), {
      ids: [firstId, secondId, excludedId],
      sessionTypes: ['Guest Speaker'],
      search: 'Beta',
    });
    const excludedRows = await buildSessionFilters(sessionRows(), { ids: [excludedId] });

    expect(rows).toEqual([
      expect.objectContaining({ id: secondId, title: 'Beta', sessionType: 'Guest Speaker' }),
    ]);
    expect(excludedRows).toEqual([]);
  });

  it('labels and filters sessions by the status shown on their rows', async () => {
    const account = await seedTestUser({ role: 'admin' });
    const user: AccessTokenPayload = {
      userId: account.userId, email: account.email, role: account.role,
      permissions: ['read:sessions'], tokenType: 'access', jti: crypto.randomUUID(), iat: 0, exp: 1,
    };
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title) VALUES (${`Session statuses ${crypto.randomUUID()}`}) RETURNING id
    `;
    if (!program) throw new Error('Failed to seed program');
    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT (CURRENT_DATE - 7)::text AS starts_on, (CURRENT_DATE + 7)::text AS ends_on
    `;
    if (!dates) throw new Error('Failed to load fixture cycle dates');
    const { cycleId } = await seedTestProgramCycle({ programId: program.id, ...dates });

    try {
      const sessions = await sql<{ id: string }[]>`
        INSERT INTO program_sessions (program_id, title, date, start_time, end_time, cancelled_at)
        VALUES
          (${program.id}, 'Upcoming', CURRENT_DATE, TIME '17:00', TIME '18:00', NULL),
          (${program.id}, 'Completed', CURRENT_DATE - 1, TIME '17:00', TIME '18:00', NULL),
          (${program.id}, 'Cancelled', CURRENT_DATE + 1, TIME '17:00', TIME '18:00', NOW())
        RETURNING id
      `;
      const ids = sessions.map(session => session.id);
      const cases = [
        { title: 'Upcoming', status: 'upcoming', statusLabel: 'Upcoming' },
        { title: 'Completed', status: 'completed', statusLabel: 'Completed' },
        { title: 'Cancelled', status: 'cancelled', statusLabel: 'Cancelled' },
      ] as const;

      for (const row of cases) {
        const matches = await buildSessionFilters(getSessionRows(user), { ids, statuses: [row.status] });

        expect(matches).toEqual([expect.objectContaining(row)]);
      }
    } finally {
      await sql`DELETE FROM program_sessions WHERE program_id = ${program.id}`;
      await deleteTestProgramCycle(program.id, cycleId);
      await sql`DELETE FROM programs WHERE id = ${program.id}`;
      await deleteTestUser(user.userId);
    }
  });
});

/**
 * Supplies canonical session rows with two IDs for isolated SQL filter assertions.
 * @returns An unexecuted projection with no persistent fixture records.
 * @example await sessionRows() // Alpha (Regular) and Beta (Guest Speaker)
 */
function sessionRows() {
  return sql<Session[]>`
    SELECT
      fixture.id,
      fixture.title,
      CURRENT_DATE + 1 AS date,
      '17:00'::text AS start_time,
      '19:00'::text AS end_time,
      NULL::timestamptz AS cancelled_at,
      NULL::text AS description,
      '00000000-0000-4000-8000-000000000001'::uuid AS cycle_id,
      fixture.session_type,
      'Cycle'::text AS cycle,
      '00000000-0000-4000-8000-000000000002'::uuid AS program_id,
      'Program'::text AS program,
      TRUE AS enrollment_required,
      'upcoming'::text AS status,
      'Upcoming'::text AS status_label
    FROM (VALUES
      (${firstId}::uuid, 'Alpha', 'Regular'::session_type),
      (${secondId}::uuid, 'Beta', 'Guest Speaker'::session_type)
    ) fixture(id, title, session_type)
  `;
}
