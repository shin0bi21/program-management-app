import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import type { TaskListQuery } from '../../../../../contracts/staff/tasks/task.schemas.ts';
import { getTaskTableData } from './taskTableService.ts';

describe('Task list service', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('includes tasks overlapping both date bounds and restricts the page by category', async () => {
    const { firstStaff, date, nextDate, cycleId } = fixture;
    const spanning = await seedTask(fixture, { title: 'Spanning', startDate: date, dueDate: nextDate });
    const startsOnBoundary = await seedTask(fixture, { title: 'Boundary', startDate: nextDate, dueDate: nextDate });
    await seedTask(fixture, { title: 'Outside', startDate: date, dueDate: date });
    await seedTask(fixture, { title: 'Other category', category: 'meeting', startDate: nextDate, dueDate: nextDate });

    const page = await getTaskTableData(firstStaff.auth, {
      ...emptyTaskFilters, cycleIds: [cycleId], categories: ['outreach'], start: nextDate, end: nextDate,
      sort: 'startDate', direction: 'asc',
    });

    expect(page.rows.map(row => row.id)).toEqual([spanning, startsOnBoundary]);
    expect(page.nextCursor).toBeNull();
  });

  it('uses the selected cycle span across years and includes tasks without matching program assignments', async () => {
    const { firstStaff, programId } = fixture;
    const [early, late] = await sql<Array<{ id: string }>>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES ('Tasks early list cycle', '2080-02-01', '2080-02-29'), ('Tasks late list cycle', '2082-02-01', '2082-02-28')
      RETURNING id
    `;
    try {
      const first = await seedTask(fixture, { startDate: '2080-01-31', dueDate: '2080-02-01' });
      const gap = await seedTask(fixture, { startDate: '2081-02-15', dueDate: '2081-02-15', programId });
      const last = await seedTask(fixture, { startDate: '2082-02-28', dueDate: '2082-03-02', programId });
      await seedTask(fixture, { startDate: '2082-03-01', dueDate: '2082-03-01' });
      const query: TaskListQuery = { ...emptyTaskFilters, cycleIds: [early.id, late.id], sort: 'startDate', direction: 'asc' };

      const span = await getTaskTableData(firstStaff.auth, query);
      const lateOnly = await getTaskTableData(firstStaff.auth, { ...query, cycleIds: [late.id] });
      const disjoint = await getTaskTableData(firstStaff.auth, {
        ...query, cycleIds: [early.id], start: '2082-02-01', end: '2082-02-28',
      });
      const unknown = await getTaskTableData(firstStaff.auth, { ...query, cycleIds: [crypto.randomUUID()] });

      expect(span.rows.map(row => row.id)).toEqual([first, gap, last]);
      expect(lateOnly.rows.map(row => row.id)).toEqual([last]);
      expect(disjoint).toEqual({ rows: [], nextCursor: null });
      expect(unknown).toEqual({ rows: [], nextCursor: null });
    } finally {
      await sql`DELETE FROM program_cycles WHERE id IN (${early.id}, ${late.id})`;
    }
  });
});
