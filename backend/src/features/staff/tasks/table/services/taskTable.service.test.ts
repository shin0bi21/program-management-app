import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import type { TaskTableQuery } from '../contracts/taskTable.schemas.ts';
import { getTaskTableData } from './taskTable.service.ts';

describe('Task list service', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('restricts the page by cycle and category', async () => {
    const { firstStaff, date, nextDate, cycleId } = fixture;
    const spanning = await seedTask(fixture, { title: 'Spanning', startDate: date, dueDate: nextDate });
    const startsOnBoundary = await seedTask(fixture, { title: 'Boundary', startDate: nextDate, dueDate: nextDate });
    await seedTask(fixture, { title: 'Other category', category: 'meeting', startDate: nextDate, dueDate: nextDate });

    const page = await getTaskTableData(firstStaff.auth, {
      ...emptyTaskFilters, cycleIds: [cycleId], categories: ['outreach'],
      sort: 'startDate', direction: 'asc',
    });

    expect(page.rows.map(row => row.id)).toEqual([spanning, startsOnBoundary]);
    expect(page.nextCursor).toBeNull();
  });

  it('matches only tasks overlapping the selected cycles and omits gaps between disjoint cycles', async () => {
    const { firstStaff, programId } = fixture;
    const [early, late] = await sql<Array<{ id: string }>>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES ('Tasks early list cycle', '2080-02-01', '2080-02-29'), ('Tasks late list cycle', '2082-02-01', '2082-02-28')
      RETURNING id
    `;
    if (!early || !late) throw new Error('Expected seeded task cycles');
    try {
      const first = await seedTask(fixture, { startDate: '2080-01-31', dueDate: '2080-02-01' });
      const gap = await seedTask(fixture, { startDate: '2081-02-15', dueDate: '2081-02-15', programId });
      const last = await seedTask(fixture, { startDate: '2082-02-28', dueDate: '2082-03-02', programId });
      await seedTask(fixture, { startDate: '2082-03-01', dueDate: '2082-03-01' });
      const query: TaskTableQuery = { ...emptyTaskFilters, cycleIds: [early.id, late.id], sort: 'startDate', direction: 'asc' };

      const selected = await getTaskTableData(firstStaff.auth, query);
      const lateOnly = await getTaskTableData(firstStaff.auth, { ...query, cycleIds: [late.id] });
      const all = await getTaskTableData(firstStaff.auth, { ...query, cycleIds: [] });
      const unknown = await getTaskTableData(firstStaff.auth, { ...query, cycleIds: [crypto.randomUUID()] });

      expect(selected.rows.map(row => row.id)).toEqual([first, last]);
      expect(lateOnly.rows.map(row => row.id)).toEqual([last]);
      expect(all.rows.map(row => row.id)).toContain(gap);
      expect(unknown).toEqual({ rows: [], nextCursor: null });
    } finally {
      await sql`DELETE FROM program_cycles WHERE id IN (${early.id}, ${late.id})`;
    }
  });
});
