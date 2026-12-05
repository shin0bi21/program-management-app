import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from '../../../db/client';
import { ForbiddenError, NotFoundError } from '../../../errors';
import { deleteTestUser } from '../../../../tests/shared/db';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, emptyHoursFilters,
  regularHoursInput, seedHoursTask, seedHoursUser, type HoursFixture,
} from '../../../../tests/shared/hoursFixtures';
import { getHoursRows } from './hoursRowQuery';
import { deleteHours, getHoursCalendarData, getHoursSessions, setHours } from './hoursService';

describe('Hours service', () => {
  let fixture: HoursFixture;
  beforeAll(async () => { fixture = await createHoursFixture(); });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  describe('Write access', () => {
    it('rejects writes, moves and deletes for another staff member', async () => {
      const { firstStaff, secondStaff, unrelatedStaff, admin, placementDate } = fixture;
      await expect(setHours(regularHoursInput(fixture, { staffId: secondStaff.userId }), firstStaff.auth))
        .rejects.toBeInstanceOf(ForbiddenError);
      for (const staff of [secondStaff, unrelatedStaff]) {
        const entry = await setHours(regularHoursInput(fixture, { staffId: staff.userId }), admin.auth);
        await expect(setHours({ id: entry.id, date: placementDate }, firstStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(deleteHours(entry.id, firstStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(setHours({ id: entry.id, staffId: firstStaff.userId, hours: 2 }, firstStaff.auth))
          .rejects.toBeInstanceOf(ForbiddenError);
      }
    });

    it('lets project managers write their own hours and read shared staff without coworker writes', async () => {
      const manager = await seedHoursUser({ role: 'project_manager' });
      try {
        await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${manager.userId}, ${fixture.programId})`;
        const own = await setHours(regularHoursInput(fixture, { staffId: manager.userId }), manager.auth);
        expect(own.staffId).toBe(manager.userId);
        await expect(setHours(regularHoursInput(fixture), manager.auth)).rejects.toBeInstanceOf(ForbiddenError);
        const shared = await setHours(regularHoursInput(fixture), fixture.admin.auth);
        expect(await getHoursCalendarData(manager.auth, { ...emptyHoursFilters, staffIds: [fixture.firstStaff.userId] }))
          .toEqual([expect.objectContaining({ id: shared.id })]);
        await expect(deleteHours(shared.id, manager.auth)).rejects.toBeInstanceOf(ForbiddenError);
      } finally {
        await sql`DELETE FROM time_entries WHERE staff_id = ${manager.userId}`;
        await sql`DELETE FROM audit_log WHERE user_id = ${manager.userId}`;
        await deleteTestUser(manager.userId);
      }
    });
  });

  describe('Regular entries and placement', () => {
    it.each([
      ['meeting', 'Meeting'],
      ['session', 'Session'],
      ['accounting', 'Accounting'],
      ['marketing', 'Marketing'],
    ] as const)('creates a canonical own %s entry that agrees with subsequent reads', async (category, categoryLabel) => {
      const { firstStaff, programId, program } = fixture;
      const entry = await setHours(regularHoursInput(fixture, { category, hours: 2.5, note: 'Direct program time' }), firstStaff.auth);

      expect(entry).toEqual(expect.objectContaining({
        staffId: firstStaff.userId, firstName: 'Zoe', lastName: 'Wilson', programId, program,
        category, categoryLabel, type: 'regular', sessionId: null, hours: 2.5, note: 'Direct program time',
      }));
      expect(entry).not.toHaveProperty('name');
      expect(entry).not.toHaveProperty('staffName');
      expect(await getHoursCalendarData(firstStaff.auth, emptyHoursFilters)).toEqual([entry]);
    });

    it('reads and edits historical task time as regular hours with its recorded category', async () => {
      const { firstStaff, programId, activeCycleId, date } = fixture;
      const taskId = await seedHoursTask(fixture, 'Historical assignment');
      const [entry] = await sql<Array<{ id: string }>>`
        INSERT INTO time_entries (task_id, staff_id, program_id, cycle_id, category, date, hours, note)
        VALUES (${taskId}, ${firstStaff.userId}, ${programId}, ${activeCycleId}, 'marketing', ${date}, 2, 'Flyers')
        RETURNING id
      `;
      const [row] = await getHoursCalendarData(firstStaff.auth, { ...emptyHoursFilters, types: ['regular'] });
      expect(row).toMatchObject({ id: entry.id, type: 'regular', category: 'marketing', hours: 2 });
      const edited = await setHours({ id: entry.id, note: 'Printed flyers' }, firstStaff.auth);
      expect(edited).toEqual({ ...row, note: 'Printed flyers' });
      expect(await sql`SELECT task_id FROM time_entries WHERE id = ${entry.id}`).toEqual([{ taskId }]);
    });

    it('derives a reporting cycle for Operations hours', async () => {
      const entry = await setHours(regularHoursInput(fixture, { programId: fixture.operationsId, category: 'planning_prep' }), fixture.firstStaff.auth);
      expect(entry).toEqual(expect.objectContaining({ programId: fixture.operationsId, cycleId: fixture.activeCycleId }));
    });

    it('updates and deletes an own entry', async () => {
      const { firstStaff } = fixture;
      const created = await setHours(regularHoursInput(fixture), firstStaff.auth);
      const updated = await setHours({
        id: created.id, programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note',
      }, firstStaff.auth);
      expect(updated).toEqual(expect.objectContaining({ programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note' }));
      await deleteHours(created.id, firstStaff.auth);
      expect(await getHoursRows(firstStaff.auth)).toEqual([]);
    });

    it('preserves omitted values and creation metadata across concurrent edits', async () => {
      const { firstStaff, admin } = fixture;
      const created = await setHours(regularHoursInput(fixture), firstStaff.auth);
      const [original] = await sql`SELECT created_at FROM time_entries WHERE id = ${created.id}`;

      await Promise.all([
        setHours({ id: created.id, hours: 2 }, admin.auth),
        setHours({ id: created.id, note: 'Updated note' }, admin.auth),
      ]);

      const [saved] = await getHoursRows(firstStaff.auth);
      expect(saved).toEqual({ ...created, hours: 2, note: 'Updated note' });
      const [metadata] = await sql`
        SELECT created_at, created_by, updated_by
        FROM time_entries
        WHERE id = ${created.id}
      `;
      expect(metadata).toEqual({ ...original, createdBy: firstStaff.userId, updatedBy: admin.userId });

      const audits = await sql`
        SELECT action
        FROM audit_log
        WHERE table_name = 'time_entries' AND record_id = ${created.id}
        ORDER BY action
      `;
      expect(audits.map(row => row.action)).toEqual(['INSERT', 'UPDATE', 'UPDATE']);
    });

    it('rejects an edit to an unknown ID without creating an entry', async () => {
      const { firstStaff } = fixture;
      const id = crypto.randomUUID();
      await expect(setHours({ ...regularHoursInput(fixture), id }, firstStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
      expect(await getHoursRows(firstStaff.auth)).toEqual([]);
    });

    it('preserves the stored note verbatim when an edit omits it', async () => {
      const { firstStaff, placementDate } = fixture;
      const created = await setHours(regularHoursInput(fixture), firstStaff.auth);
      const note = '  Stored note with surrounding spaces.  ';
      await sql`UPDATE time_entries SET note = ${note} WHERE id = ${created.id}`;

      const moved = await setHours({ id: created.id, date: placementDate }, firstStaff.auth);

      expect(moved).toMatchObject({ date: placementDate, note });
      expect(await getHoursRows(firstStaff.auth)).toEqual([moved]);
    });

    it('moves the stored cycle atomically when placement crosses a cycle boundary', async () => {
      const { firstStaff, activeCycleId, upcomingCycleId, upcomingDate } = fixture;
      const created = await setHours(regularHoursInput(fixture), firstStaff.auth);
      expect(created.cycleId).toBe(activeCycleId);
      const moved = await setHours({ id: created.id, date: upcomingDate }, firstStaff.auth);
      expect(moved).toEqual(expect.objectContaining({ date: upcomingDate, cycleId: upcomingCycleId }));
    });

    it('preserves newer content when calendar placement changes', async () => {
      const { firstStaff, activeCycleId, placementDate } = fixture;
      const created = await setHours(regularHoursInput(fixture, { note: 'Original note' }), firstStaff.auth);
      await setHours({
        id: created.id, programId: fixture.operationsId, category: 'planning_prep', hours: 2.5, note: 'Newer saved note',
      }, firstStaff.auth);
      const moved = await setHours({ id: created.id, date: placementDate }, firstStaff.auth);
      expect(moved).toEqual(expect.objectContaining({
        staffId: firstStaff.userId, programId: fixture.operationsId, cycleId: activeCycleId, category: 'planning_prep',
        date: placementDate, hours: 2.5, note: 'Newer saved note',
      }));
      expect(await getHoursRows(firstStaff.auth)).toEqual([moved]);
    });

    it('rejects work dates without a covering cycle', async () => {
      await expect(setHours(regularHoursInput(fixture, { programId: fixture.operationsId, date: '2025-01-15' }), fixture.firstStaff.auth))
        .rejects.toMatchObject({ status: 409, message: 'No cycle covers the selected work date' });
    });

    it('rejects dates with multiple eligible cycles', async () => {
      const { date, programId } = fixture;
      const [overlap] = await sql<Array<{ id: string }>>`INSERT INTO program_cycles (title, starts_on, ends_on)
        VALUES ('Overlapping write cycle', ${date}, ${date}) RETURNING id`;
      await sql`INSERT INTO program_cycle_assignments (program_id, cycle_id) VALUES (${programId}, ${overlap.id})`;
      try {
        await expect(setHours(regularHoursInput(fixture), fixture.firstStaff.auth))
          .rejects.toMatchObject({ status: 409, message: 'Multiple cycles cover the selected work date' });
      } finally {
        await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${programId} AND cycle_id = ${overlap.id}`;
        await sql`DELETE FROM program_cycles WHERE id = ${overlap.id}`;
      }
    });
  });

  describe('Session-linked entries', () => {
    it('lists assigned sessions and derives their write scope for staff and administrators', async () => {
      const { firstStaff, unrelatedStaff, admin, date, sessionId, activeCycleId, programId } = fixture;
      expect(await getHoursSessions(firstStaff.auth, { staffId: firstStaff.userId, date }))
        .toEqual([{ id: sessionId, title: 'Hours workshop', date }]);
      expect(await getHoursSessions(unrelatedStaff.auth, { staffId: unrelatedStaff.userId, date })).toEqual([]);
      await expect(setHours({ type: 'session', staffId: unrelatedStaff.userId, sessionId, hours: 1, note: 'Unassigned' }, unrelatedStaff.auth))
        .rejects.toBeInstanceOf(NotFoundError);
      for (const staff of [firstStaff, admin]) {
        const entry = await setHours({ type: 'session', staffId: staff.userId, sessionId, hours: 2, note: 'Workshop' }, staff.auth);
        expect(entry).toEqual(expect.objectContaining({
          staffId: staff.userId, sessionId, type: 'session', category: 'session', programId, cycleId: activeCycleId, date,
        }));
        await expect(setHours({ id: entry.id, date: fixture.placementDate }, staff.auth))
          .rejects.toMatchObject({ status: 409, message: 'Session time must stay on the session date' });
        await expect(setHours({ id: entry.id, hours: 3 }, staff.auth))
          .resolves.toMatchObject({ id: entry.id, sessionId, date, hours: 3 });
      }
      expect(await getHoursSessions(admin.auth, { staffId: admin.userId, date }))
        .toEqual([{ id: sessionId, title: 'Hours workshop', date }]);
    });
  });
});
