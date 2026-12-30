import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, emptyTaskFilters, seedTask, taskInput, type TaskFixture } from '../../../../../common/test/fixtures/taskFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import { ForbiddenError, NotFoundError } from '../../../../../common/errors.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { buildTaskFilters, deleteTask, getTaskRows, setTask, setTaskStatus } from './task.service.ts';

describe('Task service', () => {
  let fixture: TaskFixture;
  beforeAll(async () => { fixture = await createTaskFixture(); });
  afterEach(async () => { await clearTaskRecords(fixture); });
  afterAll(async () => { await deleteTaskFixture(fixture); });

  describe('Reads and write scope', () => {
    it.each([
      ['outreach', 'Outreach'],
      ['accounting', 'Accounting'],
      ['marketing', 'Marketing'],
    ] as const)('returns the canonical row when a staff member creates and reads their own %s task', async (category, categoryLabel) => {
      const { firstStaff } = fixture;
      const input = taskInput(fixture, { category });
      const saved = await setTask(input, firstStaff.auth);

      expect(saved).toEqual({
        ...input, id: expect.any(String), firstName: 'Zoe', lastName: 'Wilson', program: fixture.program,
        categoryLabel, status: 'open', schedule: 'in_progress', scheduleLabel: 'In Progress', statusLabel: 'Open',
        writable: true,
      });
      await expect(getTaskRows(firstStaff.auth, sql`task.id = ${saved.id}`)).resolves.toEqual([saved]);
    });

    it('keeps staff writes self-scoped even when the task is readable', async () => {
      const { firstStaff, secondStaff } = fixture;
      const id = await seedTask(fixture);

      await expect(getTaskRows(secondStaff.auth, sql`task.id = ${id}`)).resolves.toEqual([
        expect.objectContaining({ id, writable: false }),
      ]);
      await expect(setTask(taskInput(fixture), secondStaff.auth, id))
        .rejects.toBeInstanceOf(ForbiddenError);
      await expect(setTaskStatus(id, 'closed', secondStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(deleteTask(id, secondStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);

      await deleteTask(id, firstStaff.auth);
      expect(await sql`SELECT id FROM tasks WHERE id = ${id}`).toEqual([]);
    });

    it('rejects creating a task for a coworker or reassigning an own task to them', async () => {
      const { firstStaff, secondStaff } = fixture;
      const forCoworker = taskInput(fixture, { staffId: secondStaff.userId });
      const own = await setTask(taskInput(fixture), firstStaff.auth);

      await expect(setTask(forCoworker, firstStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(setTask(forCoworker, firstStaff.auth, own.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getTaskRows(firstStaff.auth, sql`task.id = ${own.id}`)).resolves.toEqual([own]);
    });

    it('keeps a saved program the staff member has left, but requires access to choose one', async () => {
      const { admin, unrelatedStaff } = fixture;
      const input = taskInput(fixture, { staffId: unrelatedStaff.userId });
      await expect(setTask(input, unrelatedStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      const { id } = await setTask(input, admin.auth);

      const edited = await setTask({ ...input, title: 'Edited task' }, unrelatedStaff.auth, id);
      expect(edited).toMatchObject({ title: 'Edited task', programId: fixture.programId, category: input.category });
    });

    it('requires an assignee at the database boundary', async () => {
      await expect(sql`
        INSERT INTO tasks (title, category, program_id, status, start_date, due_date)
        VALUES ('Ownerless task', 'outreach', ${fixture.programId}, 'open', ${fixture.date}, ${fixture.date})
      `).rejects.toMatchObject({ code: '23502', column_name: 'staff_id' });
    });
  });

  describe('Placement', () => {
    it('updates the schedule when a task moves', async () => {
      const { admin, nextDate } = fixture;
      const created = await setTask(taskInput(fixture), admin.auth);
      const { id } = created;

      const moved = await setTask(taskInput(fixture, { startDate: nextDate, dueDate: nextDate }), admin.auth, id);

      expect(moved).toEqual({
        ...created, startDate: nextDate, dueDate: nextDate, schedule: 'upcoming', scheduleLabel: 'Upcoming', statusLabel: 'Open',
      });
      await expect(getTaskRows(admin.auth, sql`task.id = ${id}`)).resolves.toEqual([moved]);
    });

    it('allows administrators to reassign an open task before time is logged', async () => {
      const { admin, secondStaff } = fixture;
      const id = await seedTask(fixture);

      const reassigned = await setTask(taskInput(fixture, { staffId: secondStaff.userId }), admin.auth, id);

      expect(reassigned).toMatchObject({ staffId: secondStaff.userId, firstName: 'Alex', lastName: 'Smith' });
      await expect(getTaskRows(secondStaff.auth, sql`task.id = ${id}`)).resolves.toEqual([reassigned]);
    });
  });

  describe('Lifecycle', () => {
    it('allows editing, moving, and reassigning a closed task while keeping it closed', async () => {
      const { admin, firstStaff, secondStaff, nextDate } = fixture;
      const id = await seedTask(fixture);
      await setTaskStatus(id, 'closed', firstStaff.auth);

      const edited = await setTask(taskInput(fixture, { title: 'Edited closed task' }), admin.auth, id);
      expect(edited).toMatchObject({ title: 'Edited closed task', status: 'closed' });

      const moved = await setTask(taskInput(fixture, {
        title: 'Edited closed task',
        startDate: nextDate,
        dueDate: nextDate,
        staffId: secondStaff.userId,
      }), admin.auth, id);
      expect(moved).toMatchObject({
        title: 'Edited closed task',
        startDate: nextDate,
        dueDate: nextDate,
        staffId: secondStaff.userId,
        status: 'closed',
      });
    });

    it('returns 404 for an unknown task ID', async () => {
      await expect(setTask(taskInput(fixture), fixture.admin.auth, crypto.randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    });

    it('saves a revised task without changing its other fields', async () => {
      const { admin, firstStaff } = fixture;
      const created = await setTask(taskInput(fixture, { title: 'Drafted task' }), firstStaff.auth);
      const updated = await setTask(taskInput(fixture, { title: 'Revised task' }), admin.auth, created.id);

      expect(updated).toEqual({ ...created, title: 'Revised task' });
    });

    it('closes, reopens, and deletes a task', async () => {
      const { admin, firstStaff } = fixture;
      const task = await setTask(taskInput(fixture, { title: 'Lifecycle task' }), admin.auth);

      const closed = await setTaskStatus(task.id, 'closed', firstStaff.auth);
      expect(closed).toMatchObject({ status: 'closed' });

      await setTaskStatus(task.id, 'open', firstStaff.auth);
      await deleteTask(task.id, admin.auth);
      expect(await sql`SELECT id FROM tasks WHERE id = ${task.id}`).toEqual([]);
    });
  });

  describe('Rows and filters', () => {
    it('enforces staff scope independently of caller filters and task program metadata', async () => {
      const { admin, firstStaff, secondStaff, unrelatedStaff } = fixture;
      const ownId = await seedTask(fixture, { category: 'planning_prep' });
      const sharedId = await seedTask(fixture, { staffId: secondStaff.userId });
      const unrelatedId = await seedTask(fixture, { staffId: unrelatedStaff.userId });
      const readOnly: SessionUser = { ...firstStaff.auth, permissions: ['read:tasks'] };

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
      if (!dates) throw new Error('Expected task schedule dates');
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
  });
});
