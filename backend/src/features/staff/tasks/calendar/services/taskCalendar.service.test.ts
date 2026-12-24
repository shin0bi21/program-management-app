import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import { getTaskCalendarData } from './taskCalendar.service.ts';

describe('Task calendar service', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('returns complete tasks overlapping a calendar range, including those spanning both bounds', async () => {
    const { firstStaff, date, nextDate, cycleId } = fixture;
    const [dates] = await sql<Array<{ previousDate: string; endDate: string; outsideDate: string }>>`
      SELECT ${date}::date - 1 AS previous_date, ${nextDate}::date + 1 AS end_date, ${nextDate}::date + 2 AS outside_date
    `;
    if (!dates) throw new Error('Expected calendar dates');
    const spanning = await seedTask(fixture, { startDate: dates.previousDate, dueDate: dates.endDate });
    const inside = await seedTask(fixture, { startDate: date, dueDate: date });
    const boundary = await seedTask(fixture, { startDate: nextDate, dueDate: dates.endDate });
    await seedTask(fixture, { startDate: dates.outsideDate, dueDate: dates.outsideDate });

    const rows = await getTaskCalendarData(firstStaff.auth, {
      ...emptyTaskFilters, cycleIds: [cycleId], start: date, end: nextDate,
    });

    expect(rows).toEqual([
      expect.objectContaining({ id: spanning, startDate: dates.previousDate, dueDate: dates.endDate }),
      expect.objectContaining({ id: inside, startDate: date, dueDate: date }),
      expect.objectContaining({ id: boundary, startDate: nextDate, dueDate: dates.endDate }),
    ]);
  });

  it('includes leap-day tasks and later tasks in a multi-year range', async () => {
    const { firstStaff } = fixture;
    const start = '2080-02-29';
    const end = '2082-12-31';
    const [cycle] = await sql<Array<{ id: string }>>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES ('Tasks multi-year calendar cycle', ${start}, ${end})
      RETURNING id
    `;
    if (!cycle) throw new Error('Expected seeded cycle');
    try {
      const first = await seedTask(fixture, { startDate: start, dueDate: start });
      const last = await seedTask(fixture, { startDate: end, dueDate: end });

      const rows = await getTaskCalendarData(firstStaff.auth, { ...emptyTaskFilters, cycleIds: [cycle.id], start, end });
      const disjoint = await getTaskCalendarData(firstStaff.auth, {
        ...emptyTaskFilters, cycleIds: [cycle.id], start: '2083-01-01', end: '2083-01-02',
      });

      expect(rows.map(row => row.id)).toEqual([first, last]);
      expect(disjoint).toEqual([]);
    } finally {
      await sql`DELETE FROM program_cycles WHERE id = ${cycle.id}`;
    }
  });
});
