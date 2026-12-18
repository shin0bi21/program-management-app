import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { ConflictError, NotFoundError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import {
  deleteTestProgramCycle,
  deleteTestUser,
  seedTestProgramCycle,
  seedTestUser,
  sql,
} from '../../../../common/test/db.ts';
import { sessionTypeSchema } from '../../../../contracts/common/validation/programming.ts';
import { sessionStatusSchema } from '../../../../contracts/programming/sessions/session.schemas.ts';
import { getSessionReferenceData, setSession } from './sessionService.ts';

interface ScheduleDates {
  past: string;
  today: string;
  start: string;
  edit: string;
  nextCycle: string;
  outside: string;
}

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
    programId = program.id;
    [dates] = await sql<ScheduleDates[]>`
      SELECT CURRENT_DATE - 1 AS past, CURRENT_DATE AS today, CURRENT_DATE + 1 AS start,
        CURRENT_DATE + 8 AS edit, CURRENT_DATE + 21 AS next_cycle, CURRENT_DATE + 35 AS outside
    `;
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

  it('preserves the latest full edit when saving a date and resolves the destination cycle', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Original', date: dates.start }, user);
    await setSession({
      id, sessionType: 'Guest Speaker', title: 'Latest title', description: 'Latest description',
      date: dates.edit, startTime: '02:30', endTime: '04:00',
    }, user);

    const session = await setSession({ id, date: dates.nextCycle }, user);

    expect(session).toMatchObject({
      id, programId, cycleId: nextCycleId, date: dates.nextCycle,
      title: 'Latest title', description: 'Latest description', sessionType: 'Guest Speaker',
      startTime: '02:30', endTime: '04:00',
    });
  });

  it('preserves omitted update fields and clears nullable fields only when supplied as null', async () => {
    const created = await setSession({
      programId, sessionType: 'Regular', title: 'Original', date: dates.start, description: 'Keep this description',
    }, user);
    const edited = await setSession({ id: created.id, title: 'Updated' }, user);

    expect(edited).toMatchObject({
      sessionType: created.sessionType, title: 'Updated', date: created.date,
      startTime: created.startTime, endTime: created.endTime, description: 'Keep this description',
    });

    const cleared = await setSession({ id: created.id, description: null }, user);
    expect(cleared.description).toBeNull();
  });

  it('rejects unassigned and overlapping dates', async () => {
    const input = { programId, sessionType: 'Regular', title: 'Workshop' } as const;
    await expect(setSession({ ...input, date: dates.outside }, user)).rejects.toThrow('No assigned cycle covers');

    const { id } = await setSession({ ...input, date: dates.start }, user);
    await expect(setSession({ id, date: dates.outside }, user)).rejects.toThrow('No assigned cycle covers');
    await expect(setSession({
      id, title: 'Invalid edit', date: dates.nextCycle, startTime: '10:00', endTime: '11:00',
    }, user)).rejects.toThrow('Sessions must fall within the cycle date range');
    const overlap = await seedTestProgramCycle({ programId, startsOn: dates.edit, endsOn: dates.edit });

    try {
      await expect(setSession({ ...input, date: dates.edit }, user)).rejects.toThrow('Multiple assigned cycles cover');
      await expect(setSession({ id, date: dates.edit }, user)).rejects.toThrow('Multiple assigned cycles cover');
    } finally {
      await deleteTestProgramCycle(programId, overlap.cycleId);
    }
  });

  it('only reschedules active sessions between future dates', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    for (const date of [dates.today, dates.past]) {
      await expect(setSession({ id, date }, user)).rejects.toThrow('Session destination must be after today');
    }

    await sql`UPDATE program_sessions SET cancelled_at = NOW() WHERE id = ${id}`;
    await expect(setSession({ id, date: dates.edit }, user)).rejects.toBeInstanceOf(ConflictError);
    for (const date of [dates.today, dates.past]) {
      await sql`UPDATE program_sessions SET cancelled_at = NULL, date = ${date} WHERE id = ${id}`;
      await expect(setSession({ id, date: dates.edit }, user)).rejects.toBeInstanceOf(ConflictError);
    }
  });

  it('keeps a session with recorded activity in its original cycle', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    await sql`
      INSERT INTO session_notes (session_id, category, details)
      VALUES (${id}, 'general', 'Planning note')
    `;

    await expect(setSession({ id, date: dates.nextCycle }, user)).rejects.toThrow('Sessions with recorded data');
    await expect(setSession({ id, date: dates.edit }, user)).resolves.toMatchObject({ cycleId, date: dates.edit });
  });

  it('updates the work dates of linked hours when the session is rescheduled', async () => {
    const { id } = await setSession({ programId, sessionType: 'Regular', title: 'Workshop', date: dates.start }, user);
    await sql`
      INSERT INTO time_entries (staff_id, program_id, cycle_id, session_id, category, date, hours, note)
      VALUES
        (${user.userId}, ${programId}, ${cycleId}, ${id}, 'session', ${dates.start}, 1.5, 'Delivery'),
        (${user.userId}, ${programId}, ${cycleId}, ${id}, 'session', ${dates.start}, 2, 'Additional delivery'),
        (${user.userId}, ${programId}, ${cycleId}, NULL, 'meeting', ${dates.start}, 1, 'Meeting')
    `;

    await expect(setSession({ id, date: dates.nextCycle }, user)).rejects.toThrow('Sessions with recorded data');
    await setSession({ id, date: dates.edit }, user);

    const entries = await sql`
      SELECT session_id, cycle_id, date, hours::double precision, note
      FROM time_entries
      WHERE program_id = ${programId}
      ORDER BY hours
    `;
    expect(entries).toEqual([
      { sessionId: null, cycleId, date: dates.start, hours: 1, note: 'Meeting' },
      { sessionId: id, cycleId, date: dates.edit, hours: 1.5, note: 'Delivery' },
      { sessionId: id, cycleId, date: dates.edit, hours: 2, note: 'Additional delivery' },
    ]);
  });

  it('requires an existing record for a save with a session ID', async () => {
    await expect(setSession({ id: crypto.randomUUID(), date: dates.edit }, user)).rejects.toBeInstanceOf(NotFoundError);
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
