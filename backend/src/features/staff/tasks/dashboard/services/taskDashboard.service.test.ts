import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from '../../../../../common/test/db.ts';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, seedTask, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { getAssignedTasks } from './taskDashboard.service.ts';

describe('Task dashboard service', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('limits the open selector to readable staff, optional assignee, and open tasks', async () => {
    const { firstStaff, secondStaff, unrelatedStaff } = fixture;
    const ownId = await seedTask(fixture, { title: 'Own task' });
    const sharedId = await seedTask(fixture, { title: 'Shared task', staffId: secondStaff.userId });
    await seedTask(fixture, { title: 'Unrelated task', staffId: unrelatedStaff.userId });
    const closedId = await seedTask(fixture, { title: 'Closed task', status: 'closed' });

    expect(await getAssignedTasks(firstStaff.auth, {})).toEqual([
      expect.objectContaining({ id: ownId, writable: true }),
      expect.objectContaining({ id: sharedId, programId: fixture.programId, writable: false }),
    ]);
    expect(await getAssignedTasks(firstStaff.auth, { staffId: secondStaff.userId })).toEqual([
      expect.objectContaining({ id: sharedId }),
    ]);
    expect(await getAssignedTasks(firstStaff.auth, { staffId: unrelatedStaff.userId })).toEqual([]);
    expect(await sql`SELECT status FROM tasks WHERE id = ${closedId}`).toEqual([{ status: 'closed' }]);
  });

  it('orders open tasks by due date, then title and ID', async () => {
    const { firstStaff } = fixture;
    const laterDates = { startDate: '2026-08-10', dueDate: '2026-08-20' };
    const laterTitle = await seedTask(fixture, { ...laterDates, title: 'Workshop supplies' });
    const firstTitleIds = await Promise.all([
      seedTask(fixture, { ...laterDates, title: 'Arrange transport' }),
      seedTask(fixture, { ...laterDates, title: 'Arrange transport' }),
    ]);
    const dueSooner = await seedTask(fixture, { title: 'Write reminder', startDate: '2026-08-12', dueDate: '2026-08-13' });

    const rows = await getAssignedTasks(firstStaff.auth, { staffId: firstStaff.userId });

    expect(rows.map(row => row.id)).toEqual([dueSooner, ...firstTitleIds.sort(), laterTitle]);
  });
});
