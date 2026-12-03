import { clearTaskRecords, createTaskFixture, deleteTaskFixture, seedTask, seedTaskHours, type TaskFixture } from '../../../../tests/shared/taskFixtures';
import { sql } from '../../../db/client';
import type { AccessTokenPayload } from '../../../types/auth';
import { getTaskRows } from './taskRowQuery';

describe('Task row query', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('enforces staff scope independently of caller filters and task program metadata', async () => {
    const { admin, firstStaff, secondStaff, unrelatedStaff } = fixture;
    const ownId = await seedTask(fixture);
    const sharedId = await seedTask(fixture, { staffId: secondStaff.userId });
    const unrelatedId = await seedTask(fixture, { staffId: unrelatedStaff.userId });
    const readOnly: AccessTokenPayload = { ...firstStaff.auth, permissions: ['read:tasks'] };

    const ownAndShared = await getTaskRows(firstStaff.auth);
    const restricted = await getTaskRows(readOnly, sql`TRUE OR task.id = ${unrelatedId}`);
    const adminRows = await getTaskRows(admin.auth, sql`task.id IN (${ownId}, ${sharedId}, ${unrelatedId})`);

    expect(ownAndShared).toHaveLength(2);
    expect(ownAndShared).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: ownId, writable: true }),
      expect.objectContaining({ id: sharedId, programId: null, writable: false }),
    ]));
    expect(restricted.map(row => row.id).sort()).toEqual([ownId, sharedId].sort());
    expect(restricted.every(row => !row.writable)).toBe(true);
    expect(adminRows.map(row => row.id).sort()).toEqual([ownId, sharedId, unrelatedId].sort());
    expect(adminRows.every(row => row.writable)).toBe(true);
    await expect(getTaskRows(firstStaff.auth, sql`task.id = ${unrelatedId}`)).resolves.toEqual([]);
  });

  it('projects completed state and numeric daily totals in business-date order', async () => {
    const { firstStaff, date, nextDate } = fixture;
    const id = await seedTask(fixture, { category: 'planning_prep', state: 'completed' });
    await seedTaskHours(fixture, id, { date: nextDate, hours: 2 });
    await seedTaskHours(fixture, id, { hours: 0.5 });
    await seedTaskHours(fixture, id, { hours: 1 });

    const rows = await getTaskRows(firstStaff.auth);

    expect(rows).toEqual([expect.objectContaining({
      id, categoryLabel: 'Planning / Prep', state: 'completed', status: 'completed', statusLabel: 'Completed',
      hoursLogged: 3.5, loggedHoursByDate: [{ date, hours: 1.5 }, { date: nextDate, hours: 2 }],
    })]);
  });
});
