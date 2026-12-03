import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, seedTaskHours, type TaskFixture } from '../../../../tests/shared/taskFixtures';
import { sql } from '../../../db/client';
import { getTasksCalendarData } from './taskCalendarService';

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
    const spanning = await seedTask(fixture, { startDate: dates.previousDate, dueDate: dates.endDate });
    const inside = await seedTask(fixture, { startDate: date, dueDate: date });
    const boundary = await seedTask(fixture, { startDate: nextDate, dueDate: dates.endDate });
    await seedTask(fixture, { startDate: dates.outsideDate, dueDate: dates.outsideDate });

    const rows = await getTasksCalendarData(firstStaff.auth, {
      ...emptyTaskFilters, cycleIds: [cycleId], start: date, end: nextDate,
    });

    expect(rows).toEqual([
      expect.objectContaining({ id: spanning, startDate: dates.previousDate, dueDate: dates.endDate }),
      expect.objectContaining({ id: inside, startDate: date, dueDate: date }),
      expect.objectContaining({ id: boundary, startDate: nextDate, dueDate: dates.endDate }),
    ]);
  });

  it('filters completed tasks and returns their logged hours in the calendar', async () => {
    const { firstStaff, date, cycleId } = fixture;
    const completed = await seedTask(fixture, { state: 'completed' });
    await seedTaskHours(fixture, completed);
    await seedTask(fixture);

    const rows = await getTasksCalendarData(firstStaff.auth, {
      ...emptyTaskFilters, cycleIds: [cycleId], start: date, end: date, statuses: ['completed'],
    });

    expect(rows).toEqual([expect.objectContaining({ id: completed, state: 'completed', status: 'completed', hoursLogged: 1 })]);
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
    try {
      const first = await seedTask(fixture, { startDate: start, dueDate: start });
      const last = await seedTask(fixture, { startDate: end, dueDate: end });

      const rows = await getTasksCalendarData(firstStaff.auth, { ...emptyTaskFilters, cycleIds: [cycle.id], start, end });
      const disjoint = await getTasksCalendarData(firstStaff.auth, {
        ...emptyTaskFilters, cycleIds: [cycle.id], start: '2083-01-01', end: '2083-01-02',
      });

      expect(rows.map(row => row.id)).toEqual([first, last]);
      expect(disjoint).toEqual([]);
    } finally {
      await sql`DELETE FROM program_cycles WHERE id = ${cycle.id}`;
    }
  });
});
