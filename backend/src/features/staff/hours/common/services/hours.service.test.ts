import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { NotFoundError } from '../../../../../common/errors.ts';
import { deleteTestUser, sql } from '../../../../../common/test/db.ts';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, emptyHoursFilters,
  hoursInput, seedHoursTask, seedHoursUser, type HoursFixture,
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

  describe('Table and calendar reads', () => {
    it('searches the complete policy-scoped calendar collection', async () => {
      const { firstStaff, programId, date } = fixture;
      const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
        (staff_id, program_id, category, date, hours, note)
        VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${date}, 1, 'Search marker') RETURNING id`;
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
      const query: HoursCalendarQuery = { ...emptyHoursFilters, search };

      const table = await getHoursTableData(firstStaff.auth, { ...query, sort: 'date', direction: 'asc' });
      const calendar = await getHoursCalendarData(firstStaff.auth, query);

      const expected = [expect.objectContaining({ id: entry.id, category, categoryLabel })];
      expect(table.rows).toEqual(expected);
      expect(calendar).toEqual(expected);
    });

    it('applies inclusive date bounds to calendar and paginated table reads', async () => {
      const { firstStaff, programId, date, nextDate, placementDate } = fixture;
      const ids: string[] = [];
      for (const workDate of [date, nextDate, placementDate]) {
        const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
          (staff_id, program_id, category, date, hours, note)
          VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${workDate}, 1, 'Date range') RETURNING id`;
        ids.push(entry.id);
      }
      const query = { ...emptyHoursFilters, start: nextDate, end: placementDate };
      const table = await getHoursTableData(firstStaff.auth, { ...query, sort: 'date', direction: 'asc' });
      const calendar = await getHoursCalendarData(firstStaff.auth, query);

      const expectedIds = ids.slice(1).sort();
      expect(table.rows.map(row => row.id).sort()).toEqual(expectedIds);
      expect(table.nextCursor).toBeNull();
      expect(calendar.map(row => row.id).sort()).toEqual(expectedIds);
    });

    it('filters selected cycles without widening readable staff scope', async () => {
      const { firstStaff, unrelatedStaff, activeCycleId, upcomingCycleId, programId, date, upcomingDate } = fixture;
      const ids: string[] = [];
      for (const workDate of [date, upcomingDate]) {
        const [entry] = await sql<Array<{ id: string }>>`INSERT INTO time_entries
          (staff_id, program_id, category, date, hours, note)
          VALUES (${firstStaff.userId}, ${programId}, 'meeting', ${workDate}, 1, 'Multiple cycles') RETURNING id`;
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
        await expect(setHours({ id: entry.id, date: placementDate }, firstStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
        await expect(deleteHours(entry.id, firstStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
        await expect(setHours({ id: entry.id, staffId: firstStaff.userId, hours: 2 }, firstStaff.auth))
          .rejects.toBeInstanceOf(NotFoundError);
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

    it('reads and edits historical task time with its recorded category', async () => {
      const { firstStaff, programId, date } = fixture;
      const taskId = await seedHoursTask(fixture, 'Historical assignment');
      const [entry] = await sql<Array<{ id: string }>>`
        INSERT INTO time_entries (task_id, staff_id, program_id, category, date, hours, note)
        VALUES (${taskId}, ${firstStaff.userId}, ${programId}, 'marketing', ${date}, 2, 'Flyers')
        RETURNING id
      `;
      const [row] = await getHoursCalendarData(firstStaff.auth, emptyHoursFilters);
      expect(row).toMatchObject({ id: entry.id, category: 'marketing', hours: 2 });
      const edited = await setHours({ id: entry.id, note: 'Printed flyers' }, firstStaff.auth);
      expect(edited).toEqual({ ...row, note: 'Printed flyers' });
      expect(await sql`SELECT task_id FROM time_entries WHERE id = ${entry.id}`).toEqual([{ taskId }]);
    });

    it('updates and deletes an own entry', async () => {
      const { firstStaff } = fixture;
      const created = await setHours(hoursInput(fixture), firstStaff.auth);
      const updated = await setHours({
        id: created.id, programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note',
      }, firstStaff.auth);
      expect(updated).toEqual(expect.objectContaining({ programId: fixture.operationsId, category: 'planning_prep', hours: 1.5, note: 'Updated note' }));
      await deleteHours(created.id, firstStaff.auth);
      expect(await getHoursRows(firstStaff.auth)).toEqual([]);
    });

    it('preserves omitted values across concurrent edits', async () => {
      const { firstStaff, admin } = fixture;
      const created = await setHours(hoursInput(fixture), firstStaff.auth);

      await Promise.all([
        setHours({ id: created.id, hours: 2 }, admin.auth),
        setHours({ id: created.id, note: 'Updated note' }, admin.auth),
      ]);

      const [saved] = await getHoursRows(firstStaff.auth);
      expect(saved).toEqual({ ...created, hours: 2, note: 'Updated note' });
    });

    it('rejects an edit to an unknown ID', async () => {
      const { firstStaff } = fixture;
      await expect(setHours({ ...hoursInput(fixture), id: crypto.randomUUID() }, firstStaff.auth))
        .rejects.toBeInstanceOf(NotFoundError);
    });

    it('preserves the stored note verbatim when an edit omits it', async () => {
      const { firstStaff, placementDate } = fixture;
      const created = await setHours(hoursInput(fixture), firstStaff.auth);
      const note = '  Stored note with surrounding spaces.  ';
      await sql`UPDATE time_entries SET note = ${note} WHERE id = ${created.id}`;

      const moved = await setHours({ id: created.id, date: placementDate }, firstStaff.auth);

      expect(moved).toMatchObject({ date: placementDate, note });
      expect(await getHoursRows(firstStaff.auth)).toEqual([moved]);
    });

    it('preserves newer content when calendar placement changes', async () => {
      const { firstStaff } = fixture;
      const created = await setHours(hoursInput(fixture, { note: 'Original note' }), firstStaff.auth);
      await setHours({
        id: created.id, programId: fixture.operationsId, category: 'planning_prep', hours: 2.5, note: 'Newer saved note',
      }, firstStaff.auth);
      const outsideCycle = '2025-01-15';
      const moved = await setHours({ id: created.id, date: outsideCycle }, firstStaff.auth);
      expect(moved).toEqual(expect.objectContaining({
        staffId: firstStaff.userId, programId: fixture.operationsId, cycle: null, category: 'planning_prep',
        date: outsideCycle, hours: 2.5, note: 'Newer saved note',
      }));
      expect(await getHoursRows(firstStaff.auth)).toEqual([moved]);
    });
  });
});
