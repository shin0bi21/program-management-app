import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, seedTask, seedTaskHours, taskInput, type TaskFixture } from '../../../../tests/shared/taskFixtures';
import { sql } from '../../../db/client';
import { ForbiddenError, NotFoundError } from '../../../errors';
import { deleteTask, getAssignedTasks, setTask, updateTaskPlacement, updateTaskState } from './taskService';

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
        categoryLabel, state: 'open', status: 'open', schedule: 'in_progress', statusLabel: 'Open',
        writable: true,
      });
      await expect(getAssignedTasks(firstStaff.auth, { staffId: firstStaff.userId })).resolves.toEqual([saved]);
    });

    it('limits the open selector to readable staff, optional assignee, and open tasks', async () => {
      const { firstStaff, secondStaff, unrelatedStaff } = fixture;
      const ownId = await seedTask(fixture, { title: 'Own task' });
      const sharedId = await seedTask(fixture, { title: 'Shared task', staffId: secondStaff.userId });
      await seedTask(fixture, { title: 'Unrelated task', staffId: unrelatedStaff.userId });
      const closedId = await seedTask(fixture, { title: 'Closed task', state: 'closed' });

      expect(await getAssignedTasks(firstStaff.auth, {})).toEqual([
        expect.objectContaining({ id: ownId, writable: true }),
        expect.objectContaining({ id: sharedId, programId: fixture.programId, writable: false }),
      ]);
      expect(await getAssignedTasks(firstStaff.auth, { staffId: secondStaff.userId })).toEqual([
        expect.objectContaining({ id: sharedId }),
      ]);
      expect(await getAssignedTasks(firstStaff.auth, { staffId: unrelatedStaff.userId })).toEqual([]);
      expect(await sql`SELECT state FROM tasks WHERE id = ${closedId}`).toEqual([{ state: 'closed' }]);
    });

    it('lets project managers manage their own tasks and read shared staff tasks', async () => {
      const { manager } = fixture;
      const sharedId = await seedTask(fixture);

      const own = await setTask(taskInput(fixture, { staffId: manager.userId }), manager.auth);

      expect(own).toMatchObject({ staffId: manager.userId, writable: true });
      await expect(setTask(taskInput(fixture), manager.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getAssignedTasks(manager.auth, {})).resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ id: sharedId, writable: false }),
      ]));
      await expect(updateTaskState(sharedId, 'closed', manager.auth)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('keeps staff writes self-scoped even when the task is readable', async () => {
      const { firstStaff, secondStaff, date } = fixture;
      const id = await seedTask(fixture);

      await expect(setTask(taskInput(fixture), secondStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(updateTaskPlacement(id, { startDate: date, dueDate: date }, secondStaff.auth))
        .rejects.toBeInstanceOf(NotFoundError);
      await expect(updateTaskState(id, 'closed', secondStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
      await expect(deleteTask(id, secondStaff.auth)).rejects.toBeInstanceOf(NotFoundError);

      await deleteTask(id, firstStaff.auth);
      expect(await sql`SELECT id FROM tasks WHERE id = ${id}`).toEqual([]);
    });

    it('preserves historical Hours categories when editing a task', async () => {
      const { firstStaff, programId, date, nextDate, cycleId } = fixture;
      const taskId = await seedTask(fixture, { programId, category: 'outreach' });
      const otherTaskId = await seedTask(fixture, { programId, category: 'outreach' });
      const firstEntryId = await seedTaskHours(fixture, taskId);
      const secondEntryId = await seedTaskHours(fixture, taskId, { date: nextDate, hours: 2.5 });
      const otherEntryId = await seedTaskHours(fixture, otherTaskId);

      const saved = await setTask(taskInput(fixture, { programId, category: 'marketing' }), firstStaff.auth, taskId);

      expect(saved).toMatchObject({ id: taskId, category: 'marketing' });
      const entries = await sql`
        SELECT id, task_id, category, date, hours::double precision, program_id, cycle_id, note
        FROM time_entries
        WHERE id IN ${sql([firstEntryId, secondEntryId, otherEntryId])}
      `;
      const details = { programId, cycleId, note: 'Worked on task' };
      expect(entries).toEqual(expect.arrayContaining([
        { ...details, id: firstEntryId, taskId, category: 'outreach', date, hours: 1 },
        { ...details, id: secondEntryId, taskId, category: 'outreach', date: nextDate, hours: 2.5 },
        { ...details, id: otherEntryId, taskId: otherTaskId, category: 'outreach', date, hours: 1 },
      ]));

      const audits = await sql`
        SELECT transaction_id, table_name, record_id, old_data->>'category' AS previous_category,
          new_data->>'category' AS category
        FROM audit_log
        WHERE user_id = ${firstStaff.userId} AND action = 'UPDATE'
      `;
      const change = { previousCategory: 'outreach', category: 'marketing', transactionId: expect.any(String) };
      expect(audits).toEqual([{ ...change, tableName: 'tasks', recordId: taskId }]);
    });

    it('requires an assignee at the database boundary', async () => {
      await expect(sql`
        INSERT INTO tasks (title, category, program_id, state, start_date, due_date)
        VALUES ('Ownerless task', 'outreach', ${fixture.programId}, 'open', ${fixture.date}, ${fixture.date})
      `).rejects.toMatchObject({ code: '23502', column_name: 'staff_id' });
    });
  });

  describe('Placement', () => {
    it('preserves newer task content and state when placement changes', async () => {
      const { admin, nextDate } = fixture;
      const id = await seedTask(fixture, { title: 'Original task', details: 'Original details' });
      const input = taskInput(fixture, {
        title: 'Newer task title', details: 'Newer task details', category: 'planning_prep',
      });
      const updated = await setTask(input, admin.auth, id);

      const moved = await updateTaskPlacement(id, { startDate: nextDate, dueDate: nextDate }, admin.auth);

      expect(moved).toEqual({
        ...updated, startDate: nextDate, dueDate: nextDate, schedule: 'upcoming', statusLabel: 'Open',
      });
      await expect(getAssignedTasks(admin.auth, { staffId: moved.staffId })).resolves.toEqual([moved]);
    });

    it('allows administrators to reassign an open task before time is logged', async () => {
      const { admin, secondStaff, date } = fixture;
      const id = await seedTask(fixture);

      const reassigned = await updateTaskPlacement(id, {
        startDate: date, dueDate: date, staffId: secondStaff.userId,
      }, admin.auth);

      expect(reassigned).toMatchObject({ staffId: secondStaff.userId, firstName: 'Alex', lastName: 'Smith' });
      await expect(getAssignedTasks(secondStaff.auth, { staffId: secondStaff.userId })).resolves.toEqual([reassigned]);
    });
  });

  describe('Lifecycle and auditing', () => {
    it('requires a closed task to be reopened before editing or moving it', async () => {
      const { admin, firstStaff, nextDate } = fixture;
      const id = await seedTask(fixture);
      await seedTaskHours(fixture, id);
      await updateTaskState(id, 'closed', firstStaff.auth);

      await expect(setTask(taskInput(fixture), admin.auth, id))
        .rejects.toThrow('Closed tasks must be reopened before they can be edited');
      await expect(updateTaskPlacement(id, { startDate: nextDate, dueDate: nextDate }, admin.auth))
        .rejects.toThrow('Closed tasks must be reopened before their placement can change');

      await expect(updateTaskState(id, 'open', firstStaff.auth)).resolves.toMatchObject({
        state: 'open',
      });
      await expect(setTask(taskInput(fixture, { title: 'Reopened task' }), admin.auth, id))
        .resolves.toMatchObject({ title: 'Reopened task', state: 'open' });
    });

    it('returns 404 for an unknown task ID without creating a task', async () => {
      const id = crypto.randomUUID();

      await expect(setTask(taskInput(fixture), fixture.admin.auth, id)).rejects.toBeInstanceOf(NotFoundError);
      expect(await sql`SELECT id FROM tasks WHERE id = ${id}`).toEqual([]);
    });

    it('preserves creation metadata and audits canonical rows across saves', async () => {
      const { admin, firstStaff } = fixture;
      const created = await setTask(taskInput(fixture, { title: 'Drafted task' }), firstStaff.auth);
      const updated = await setTask(taskInput(fixture, { title: 'Revised task' }), admin.auth, created.id);

      expect(updated).toEqual({ ...created, title: 'Revised task' });
      expect(await sql`SELECT created_by, updated_by FROM tasks WHERE id = ${created.id}`)
        .toEqual([{ createdBy: firstStaff.userId, updatedBy: admin.userId }]);
      const audits = await sql<{ action: string; oldData: unknown; newData: unknown }[]>`
        SELECT action, old_data, new_data
        FROM audit_log
        WHERE table_name = 'tasks' AND record_id = ${created.id}
        ORDER BY created_at
      `;
      expect(audits).toEqual([
        { action: 'INSERT', oldData: null, newData: { ...created } },
        { action: 'UPDATE', oldData: { ...created }, newData: { ...updated } },
      ]);
    });

    it('records audit snapshots for saved state changes and deletion', async () => {
      const { admin, firstStaff } = fixture;
      const task = await setTask(taskInput(fixture, { title: 'Audited task' }), admin.auth);

      const closed = await updateTaskState(task.id, 'closed', firstStaff.auth);
      expect(closed).toMatchObject({ state: 'closed' });

      const entryId = await seedTaskHours(fixture, task.id);
      await expect(deleteTask(task.id, admin.auth)).rejects.toMatchObject({ status: 409 });
      await sql`DELETE FROM time_entries WHERE id = ${entryId}`;

      await updateTaskState(task.id, 'open', firstStaff.auth);
      await deleteTask(task.id, admin.auth);

      const audits = await sql`
        SELECT action, old_data->>'state' AS old_state, new_data->>'state' AS new_state
        FROM audit_log
        WHERE table_name = 'tasks' AND record_id = ${task.id}
        ORDER BY created_at
      `;
      expect(audits).toEqual([
        { action: 'INSERT', oldState: null, newState: 'open' },
        { action: 'UPDATE', oldState: 'open', newState: 'closed' },
        { action: 'UPDATE', oldState: 'closed', newState: 'open' },
        { action: 'DELETE', oldState: 'open', newState: null },
      ]);
      expect(await sql`SELECT id FROM tasks WHERE id = ${task.id}`).toEqual([]);
    });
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
