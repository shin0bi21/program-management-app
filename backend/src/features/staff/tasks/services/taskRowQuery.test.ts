import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, type TaskFixture } from '../../../../common/test/fixtures/taskFixtures.ts';
import { sql } from '../../../../common/test/db.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { buildTaskFilters, getTaskRows, resolveTaskDateRange } from './taskRowQuery.ts';

describe('Task row query', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('enforces staff scope independently of caller filters and task program metadata', async () => {
    const { admin, firstStaff, secondStaff, unrelatedStaff } = fixture;
    const ownId = await seedTask(fixture, { category: 'planning_prep' });
    const sharedId = await seedTask(fixture, { staffId: secondStaff.userId });
    const unrelatedId = await seedTask(fixture, { staffId: unrelatedStaff.userId });
    const readOnly: AccessTokenPayload = { ...firstStaff.auth, permissions: ['read:tasks'] };

    const ownAndShared = await getTaskRows(firstStaff.auth);
    const restricted = await getTaskRows(readOnly, sql`TRUE OR task.id = ${unrelatedId}`);
    const adminRows = await getTaskRows(admin.auth, sql`task.id IN (${ownId}, ${sharedId}, ${unrelatedId})`);

    expect(ownAndShared).toHaveLength(2);
    expect(ownAndShared).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: ownId, categoryLabel: 'Planning / Prep', writable: true }),
      expect.objectContaining({ id: sharedId, programId: fixture.programId, writable: false }),
    ]));
    expect(restricted.map(row => row.id).sort()).toEqual([ownId, sharedId].sort());
    expect(restricted.every(row => !row.writable)).toBe(true);
    expect(adminRows.map(row => row.id).sort()).toEqual([ownId, sharedId, unrelatedId].sort());
    expect(adminRows.every(row => row.writable)).toBe(true);
    await expect(getTaskRows(firstStaff.auth, sql`task.id = ${unrelatedId}`)).resolves.toEqual([]);
  });
});

describe('Task row filters', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  it('searches titles and displayed category labels and narrows results to selected readable staff', async () => {
    const { firstStaff, secondStaff, unrelatedStaff } = fixture;
    const firstId = await seedTask(fixture, { title: 'Workshop poster' });
    const secondId = await seedTask(fixture, { title: 'Workshop schedule', category: 'planning_prep', staffId: secondStaff.userId });
    await seedTask(fixture, { title: 'Workshop notes', category: 'planning_prep', staffId: unrelatedStaff.userId });
    await seedTask(fixture, { title: 'General outreach' });

    const titleMatches = await getTaskRows(firstStaff.auth, buildTaskFilters({ ...emptyTaskFilters, search: 'workshop' }));
    const categoryMatches = await getTaskRows(firstStaff.auth, buildTaskFilters({ ...emptyTaskFilters, search: 'planning / prep' }));
    const staffMatches = await getTaskRows(firstStaff.auth, buildTaskFilters({
      ...emptyTaskFilters, search: 'workshop', staffIds: [secondStaff.userId, unrelatedStaff.userId],
    }));

    expect(titleMatches.map(row => row.id).sort()).toEqual([firstId, secondId].sort());
    expect(categoryMatches.map(row => row.id)).toEqual([secondId]);
    expect(staffMatches.map(row => row.id)).toEqual([secondId]);
  });

  it('labels task schedules and filters tasks by the same status shown on their rows', async () => {
    const { firstStaff, date, nextDate } = fixture;
    const [dates] = await sql<Array<{ yesterday: string; upcomingDueDate: string }>>`
      SELECT ${date}::date - 1 AS yesterday, ${nextDate}::date + 1 AS upcoming_due_date
    `;
    const cases = [
      { status: 'open', schedule: 'upcoming', scheduleLabel: 'Upcoming', statusLabel: 'Open', startDate: nextDate, dueDate: dates.upcomingDueDate },
      { status: 'open', schedule: 'in_progress', scheduleLabel: 'In Progress', statusLabel: 'Open', startDate: date, dueDate: date },
      { status: 'open', schedule: 'overdue', scheduleLabel: 'Overdue', statusLabel: 'Open', startDate: dates.yesterday, dueDate: dates.yesterday },
      { status: 'closed', schedule: null, scheduleLabel: null, statusLabel: 'Closed', startDate: date, dueDate: date },
    ] as const;
    const rows = [];
    for (const { status, schedule, scheduleLabel, statusLabel, startDate, dueDate } of cases) {
      const id = await seedTask(fixture, { status, startDate, dueDate });
      rows.push({ id, status, schedule, scheduleLabel, statusLabel });
    }

    for (const status of ['open', 'closed'] as const) {
      const appliedFilters = buildTaskFilters({ ...emptyTaskFilters, statuses: [status] });

      const matches = await getTaskRows(firstStaff.auth, appliedFilters);
      const expected = rows.filter(row => row.status === status);
      expect(matches).toHaveLength(expected.length);
      expect(matches).toEqual(expect.arrayContaining(expected.map(row => expect.objectContaining(row))));
    }
  });

  it('intersects inclusive request bounds with the span of selected cycles', async () => {
    const [early, late] = await sql<Array<{ id: string }>>`
      INSERT INTO program_cycles (title, starts_on, ends_on)
      VALUES ('Tasks early boundary', '2081-01-01', '2081-01-31'), ('Tasks late boundary', '2081-03-01', '2081-03-31')
      RETURNING id
    `;
    try {
      const request = { start: '2081-01-15', end: '2081-03-15' };

      await expect(resolveTaskDateRange({ ...request, cycleIds: [early.id, late.id] })).resolves.toEqual(request);
      await expect(resolveTaskDateRange({ ...request, cycleIds: [early.id] }))
        .resolves.toEqual({ start: request.start, end: '2081-01-31' });
      await expect(resolveTaskDateRange({ cycleIds: [late.id] }))
        .resolves.toEqual({ start: '2081-03-01', end: '2081-03-31' });
      await expect(resolveTaskDateRange({ start: '2081-03-01', end: request.end, cycleIds: [early.id] })).resolves.toBeNull();
      await expect(resolveTaskDateRange({ ...request, cycleIds: [crypto.randomUUID()] })).resolves.toBeNull();
      await expect(resolveTaskDateRange({ ...request, cycleIds: [] })).resolves.toEqual(request);
    } finally {
      await sql`DELETE FROM program_cycles WHERE id IN (${early.id}, ${late.id})`;
    }
  });
});
