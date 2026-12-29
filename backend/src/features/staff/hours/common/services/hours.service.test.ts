import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../../../../common/errors.ts';
import { deleteTestUser, sql } from '../../../../../common/test/db.ts';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, emptyHoursFilters,
  hoursInput, seedHoursUser, type HoursFixture,
} from '../../../../../common/test/fixtures/hoursFixtures.ts';
import type { HoursCalendarQuery } from '../../calendar/contracts/hoursCalendar.schemas.ts';
import { getHoursCalendarData } from '../../calendar/services/hoursCalendar.service.ts';
import { deleteHours, getHoursRows, setHours } from './hours.service.ts';
import { getHoursTableData } from '../../table/services/hoursTable.service.ts';

describe('Hours service', () => {
  let fixture: HoursFixture;
  beforeAll(async () => { fixture = await createHoursFixture(); });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('enforces own/shared staff scope even when a caller supplies a broad predicate', async () => {
    const { admin, firstStaff, secondStaff, unrelatedStaff, programId, date } = fixture;
    const entries = await sql<Array<{ id: string; staffId: string }>>`
      INSERT INTO time_entries (staff_id, program_id, category, date, hours, note) VALUES
        (${firstStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Own'),
        (${secondStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Shared'),
        (${unrelatedStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Unrelated')
      RETURNING id, staff_id
    `;
    const visibleIds = entries.filter(entry => entry.staffId !== unrelatedStaff.userId).map(entry => entry.id).sort();
    const hiddenId = entries.find(entry => entry.staffId === unrelatedStaff.userId)!.id;
    expect((await getHoursRows(firstStaff.auth)).map(row => row.id).sort()).toEqual(visibleIds);
    expect(await getHoursRows(firstStaff.auth, sql`entry.id = ${hiddenId}`)).toEqual([]);
    expect((await getHoursRows(firstStaff.auth, sql`TRUE OR entry.id = ${hiddenId}`)).map(row => row.id).sort()).toEqual(visibleIds);
    expect((await getHoursRows(admin.auth)).map(row => row.id).sort()).toEqual(entries.map(entry => entry.id).sort());
    expect(await getHoursRows(unrelatedStaff.auth)).toEqual([
      expect.objectContaining({ id: hiddenId, staffId: unrelatedStaff.userId }),
    ]);
  });

  it('keeps hours private between staff who share only an internal program', async () => {
    const { firstStaff, unrelatedStaff, programId, operationsId, date } = fixture;
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${unrelatedStaff.userId}, ${operationsId})`;
    await sql`INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
      VALUES (${unrelatedStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Unrelated')`;

    try {
      expect(await getHoursRows(firstStaff.auth)).toEqual([]);
    } finally {
      await sql`DELETE FROM user_program_assignments WHERE program_id = ${operationsId}
        AND user_id = ${unrelatedStaff.userId}`;
    }
  });

  describe('Table and calendar reads', () => {
    it('searches the complete policy-scoped calendar collection', async () => {
      const { firstStaff, programId, date } = fixture;
      const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
        (staff_id, program_id, category, date, hours, note)
        VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Search marker') RETURNING id`;
      if (!entry) throw new Error('Expected seeded entry');
      expect(await getHoursCalendarData(firstStaff.auth, { ...emptyHoursFilters, start: date, end: date, search: 'Search marker' }))
        .toEqual([expect.objectContaining({ id: entry.id, note: 'Search marker' })]);
      expect(await getHoursCalendarData(firstStaff.auth, { ...emptyHoursFilters, search: 'missing-entry' })).toEqual([]);
    });

    it.each([
      ['session', 'sEsSiOn', 'Session'],
      ['planning_prep', 'Planning / Prep', 'Planning / Prep'],
    ])('finds %s entries by their category label in both views', async (category, search, categoryLabel) => {
      const { firstStaff, programId, date } = fixture;
      const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
        (staff_id, program_id, category, date, hours, note)
        VALUES (${firstStaff.userId}, ${programId}, ${category}, ${date}, 1, 'Workshop') RETURNING id`;
      if (!entry) throw new Error('Expected seeded entry');
      const query: HoursCalendarQuery = { ...emptyHoursFilters, search };

      const table = await getHoursTableData(firstStaff.auth, { ...query, sort: 'date', direction: 'asc' });
      const calendar = await getHoursCalendarData(firstStaff.auth, query);

      const expected = [expect.objectContaining({ id: entry.id, category, categoryLabel })];
      expect(table.rows).toEqual(expected);
      expect(calendar).toEqual(expected);
    });

    it('applies inclusive date bounds to calendar reads', async () => {
      const { firstStaff, programId, date, nextDate, placementDate } = fixture;
      const ids: string[] = [];
      for (const workDate of [date, nextDate, placementDate]) {
        const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
          (staff_id, program_id, category, date, hours, note)
          VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${workDate}, 1, 'Date range') RETURNING id`;
        if (!entry) throw new Error('Expected seeded entry');
        ids.push(entry.id);
      }
      const query = { ...emptyHoursFilters, start: nextDate, end: placementDate };
      const calendar = await getHoursCalendarData(firstStaff.auth, query);

      expect(calendar.map(row => row.id).sort()).toEqual(ids.slice(1).sort());
    });

    it('filters selected cycles without widening readable staff scope', async () => {
      const { firstStaff, unrelatedStaff, activeCycleId, upcomingCycleId, programId, date, upcomingDate } = fixture;
      const ids: string[] = [];
      for (const workDate of [date, upcomingDate]) {
        const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
          (staff_id, program_id, category, date, hours, note)
          VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${workDate}, 1, 'Multiple cycles') RETURNING id`;
        if (!entry) throw new Error('Failed to seed time entry');
        ids.push(entry.id);
      }
      await sql`INSERT INTO time_entries (staff_id, program_id, category, date, hours, note)
        VALUES (${unrelatedStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Hidden cycle entry')`;
      const cases = [
        { cycleIds: [], expected: ids },
        { cycleIds: [activeCycleId], expected: [ids[0]] },
        { cycleIds: [activeCycleId, upcomingCycleId], expected: ids },
      ];
      for (const { cycleIds, expected } of cases) {
        const query = { ...emptyHoursFilters, cycleIds };
        const table = await getHoursTableData(firstStaff.auth, { ...query, sort: 'date', direction: 'asc' });
        const calendar = await getHoursCalendarData(firstStaff.auth, query);

        const expectedIds = [...expected].sort();
        expect(table.rows.map(row => row.id).sort()).toEqual(expectedIds);
        expect(calendar.map(row => row.id).sort()).toEqual(expectedIds);
      }
      const hidden = await getHoursTableData(firstStaff.auth, {
        ...emptyHoursFilters, staffIds: [unrelatedStaff.userId], cycleIds: [activeCycleId, upcomingCycleId], sort: 'date', direction: 'asc',
      });
      expect(hidden.rows).toEqual([]);
    });

    it('filters table and calendar records by category, program, and staff', async () => {
      const { firstStaff, secondStaff, programId, operationsId, date } = fixture;
      const [operations, session, shared] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
        (staff_id, program_id, category, date, hours, note) VALUES
        (${firstStaff.userId}, ${operationsId}, 'other', ${date}, 1, 'Operations'),
        (${firstStaff.userId}, ${programId}, 'session', ${date}, 1, 'Session'),
        (${secondStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Shared') RETURNING id`;
      if (!operations || !session || !shared) throw new Error('Failed to seed time entries');

      const cases: Array<{ filters: Partial<HoursCalendarQuery>; expected: string[] }> = [
        { filters: { categories: ['meeting'] }, expected: [shared.id] },
        { filters: { programIds: [operationsId] }, expected: [operations.id] },
        { filters: { programIds: [programId] }, expected: [session.id, shared.id] },
        { filters: { categories: ['session'] }, expected: [session.id] },
        { filters: { staffIds: [secondStaff.userId] }, expected: [shared.id] },
      ];
      for (const { filters, expected } of cases) {
        const query = { ...emptyHoursFilters, ...filters };
        const table = await getHoursTableData(firstStaff.auth, { ...query, sort: 'date', direction: 'asc' });
        const calendar = await getHoursCalendarData(firstStaff.auth, query);

        const expectedIds = [...expected].sort();
        expect(table.rows.map(row => row.id).sort()).toEqual(expectedIds);
        expect(calendar.map(row => row.id).sort()).toEqual(expectedIds);
      }
    });

    it('reads own and shared staff across cycles when no date range is supplied', async () => {
      const { firstStaff, secondStaff, programId, date, upcomingDate } = fixture;
      const entries = await sql<Array<{ id: string }>>`INSERT INTO time_entries
        (staff_id, program_id, category, date, hours, note) VALUES
        (${firstStaff.userId}, ${programId}, 'session', ${date}, 2, 'Delivered workshop'),
        (${secondStaff.userId}, ${programId}, 'outreach', ${upcomingDate}, 1, 'Campaign materials') RETURNING id`;
      const rows = await getHoursCalendarData(firstStaff.auth, emptyHoursFilters);
      expect(rows.map(row => row.id).sort()).toEqual(entries.map(entry => entry.id).sort());
      expect(rows).toEqual(expect.arrayContaining([
        expect.objectContaining({ staffId: firstStaff.userId, date, note: 'Delivered workshop' }),
        expect.objectContaining({ staffId: secondStaff.userId, date: upcomingDate, note: 'Campaign materials' }),
      ]));
    });
  });

  describe('Write access', () => {
    it('rejects moves and deletes of another staff member\'s entry', async () => {
      const { firstStaff, secondStaff, unrelatedStaff, admin, placementDate } = fixture;
      for (const staff of [secondStaff, unrelatedStaff]) {
        const entry = await setHours(hoursInput(fixture, { staffId: staff.userId }), admin.auth);
        await expect(setHours(hoursInput(fixture, { date: placementDate }), firstStaff.auth, entry.id)).rejects.toBeInstanceOf(NotFoundError);
        await expect(deleteHours(entry.id, firstStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
        await expect(setHours(hoursInput(fixture, { staffId: firstStaff.userId, hours: 2 }), firstStaff.auth, entry.id))
          .rejects.toBeInstanceOf(NotFoundError);
      }
    });

    it('keeps a saved program the staff member has left, but requires access to choose one', async () => {
      const { admin, secondStaff, programId, operationsId } = fixture;
      const operations = hoursInput(fixture, { staffId: secondStaff.userId, programId: operationsId, category: 'other' });
      await expect(setHours(operations, secondStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      const { id } = await setHours(operations, admin.auth);

      const edited = await setHours({ ...operations, hours: 2 }, secondStaff.auth, id);
      expect(edited).toMatchObject({ programId: operationsId, category: 'other', hours: 2 });

      const moved = await setHours({ ...operations, programId, category: 'meeting' }, secondStaff.auth, id);
      expect(moved).toMatchObject({ programId, category: 'meeting' });
      await expect(setHours(operations, secondStaff.auth, id)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('keeps a deactivated staff member on saved hours, but rejects new hours for them', async () => {
      const { admin, secondStaff } = fixture;
      const input = hoursInput(fixture, { staffId: secondStaff.userId });
      const { id } = await setHours(input, admin.auth);
      await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${secondStaff.userId}`;

      try {
        const edited = await setHours({ ...input, hours: 2 }, admin.auth, id);
        expect(edited).toMatchObject({ staffId: secondStaff.userId, hours: 2 });
        await expect(setHours(input, admin.auth)).rejects.toBeInstanceOf(NotFoundError);
      } finally {
        await sql`UPDATE user_credentials SET status = 'active' WHERE user_id = ${secondStaff.userId}`;
      }
    });

    it('lets project managers write their own hours and read shared staff without coworker writes', async () => {
      const manager = await seedHoursUser({ role: 'project_manager' });
      try {
        await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${manager.userId}, ${fixture.programId})`;
        const own = await setHours(hoursInput(fixture, { staffId: manager.userId }), manager.auth);
        expect(own.staffId).toBe(manager.userId);
        const shared = await setHours(hoursInput(fixture), fixture.admin.auth);
        expect(await getHoursCalendarData(manager.auth, { ...emptyHoursFilters, staffIds: [fixture.firstStaff.userId] }))
          .toEqual([expect.objectContaining({ id: shared.id })]);
        await expect(deleteHours(shared.id, manager.auth)).rejects.toBeInstanceOf(NotFoundError);
      } finally {
        await sql`DELETE FROM time_entries WHERE staff_id = ${manager.userId}`;
        await deleteTestUser(manager.userId);
      }
    });
  });

  describe('Entries and placement', () => {
    it.each([
      ['meeting', 'Meeting'],
      ['session', 'Session'],
      ['accounting', 'Accounting'],
      ['marketing', 'Marketing'],
    ] as const)('creates a canonical own %s entry that agrees with subsequent reads', async (category, categoryLabel) => {
      const { firstStaff, programId, program } = fixture;
      const entry = await setHours(hoursInput(fixture, { category, hours: 2.5, note: 'Direct program time' }), firstStaff.auth);

      expect(entry).toEqual(expect.objectContaining({
        staffId: firstStaff.userId, firstName: 'Zoe', lastName: 'Wilson', programId, program,
        category, categoryLabel, hours: 2.5, note: 'Direct program time',
      }));
      expect(await getHoursCalendarData(firstStaff.auth, emptyHoursFilters)).toEqual([entry]);
    });

    it('updates and deletes an own entry', async () => {
      const { firstStaff } = fixture;
      const created = await setHours(hoursInput(fixture), firstStaff.auth);
      const updated = await setHours(hoursInput(fixture, {
        programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note',
      }), firstStaff.auth, created.id);
      expect(updated).toEqual(expect.objectContaining({ programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note' }));
      await deleteHours(created.id, firstStaff.auth);
      expect(await getHoursRows(firstStaff.auth)).toEqual([]);
    });

    it('rejects an edit to an unknown ID', async () => {
      await expect(setHours(hoursInput(fixture), fixture.firstStaff.auth, crypto.randomUUID()))
        .rejects.toBeInstanceOf(NotFoundError);
    });

    it('moves an entry to a date outside every cycle', async () => {
      const { firstStaff } = fixture;
      const created = await setHours(hoursInput(fixture), firstStaff.auth);
      const outsideCycle = '2025-01-15';
      const moved = await setHours(hoursInput(fixture, { date: outsideCycle }), firstStaff.auth, created.id);
      expect(moved).toEqual({ ...created, date: outsideCycle, cycle: null });
      expect(await getHoursRows(firstStaff.auth)).toEqual([moved]);
    });
  });
});
