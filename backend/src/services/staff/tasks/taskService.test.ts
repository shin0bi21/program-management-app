import crypto from 'crypto';
import { clearTaskRecords, createTaskFixture, deleteTaskFixture, seedTask, seedTaskHours, taskInput, type TaskFixture } from '../../../../tests/shared/taskFixtures';
import { sql } from '../../../db/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../errors';
import { deleteTask, getOpenTasks, getTask, setTask, updateTaskPlacement, updateTaskState } from './taskService';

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
        ...input, id: expect.any(String), firstName: 'Zoe', lastName: 'Wilson', program: null,
        categoryLabel, state: 'open', status: 'in_progress', statusLabel: 'In Progress',
        hoursLogged: 0, loggedHoursByDate: [], completedAt: null, writable: true,
      });
      await expect(getTask(saved.id, firstStaff.auth)).resolves.toEqual(saved);
    });

    it('conceals missing and unreadable tasks with the same error', async () => {
      const { firstStaff, unrelatedStaff } = fixture;
      const unreadableId = await seedTask(fixture, { staffId: unrelatedStaff.userId });

      for (const id of [crypto.randomUUID(), unreadableId]) {
        await expect(getTask(id, firstStaff.auth)).rejects.toMatchObject({ status: 404, message: 'Task not found' });
      }
    });

    it('limits the open selector to readable staff, optional assignee, and open tasks', async () => {
      const { firstStaff, secondStaff, unrelatedStaff } = fixture;
      const ownId = await seedTask(fixture, { title: 'Own task' });
      const sharedId = await seedTask(fixture, { title: 'Shared task', staffId: secondStaff.userId });
      await seedTask(fixture, { title: 'Unrelated task', staffId: unrelatedStaff.userId });
      await seedTask(fixture, { title: 'Closed task', state: 'completed' });
      await seedTask(fixture, { title: 'Cancelled task', state: 'cancelled' });

      expect(await getOpenTasks(firstStaff.auth, {})).toEqual([
        expect.objectContaining({ id: ownId, writable: true }),
        expect.objectContaining({ id: sharedId, programId: null, writable: false }),
      ]);
      expect(await getOpenTasks(firstStaff.auth, { staffId: secondStaff.userId })).toEqual([
        expect.objectContaining({ id: sharedId }),
      ]);
      expect(await getOpenTasks(firstStaff.auth, { staffId: unrelatedStaff.userId })).toEqual([]);
    });

    it('lets project managers manage their own tasks and read shared staff tasks', async () => {
      const { manager } = fixture;
      const sharedId = await seedTask(fixture);

      const own = await setTask(taskInput(fixture, { staffId: manager.userId }), manager.auth);

      expect(own).toMatchObject({ staffId: manager.userId, writable: true });
      await expect(setTask(taskInput(fixture), manager.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getTask(sharedId, manager.auth)).resolves.toMatchObject({ id: sharedId, writable: false });
      await expect(updateTaskState(sharedId, 'completed', manager.auth)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('keeps staff writes self-scoped even when the task is readable', async () => {
      const { firstStaff, secondStaff, date } = fixture;
      const id = await seedTask(fixture);

      await expect(setTask(taskInput(fixture), secondStaff.auth)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(updateTaskPlacement(id, { startDate: date, dueDate: date }, secondStaff.auth))
        .rejects.toBeInstanceOf(NotFoundError);
      await expect(updateTaskState(id, 'completed', secondStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
      await expect(deleteTask(id, secondStaff.auth)).rejects.toBeInstanceOf(NotFoundError);

      await deleteTask(id, firstStaff.auth);
      await expect(getTask(id, firstStaff.auth)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('recategorizes all linked hours and audits them with the task update', async () => {
      const { firstStaff, programId, date, nextDate, cycleId } = fixture;
      const taskId = await seedTask(fixture, { programId, category: 'outreach' });
      const otherTaskId = await seedTask(fixture, { programId, category: 'outreach' });
      const firstEntryId = await seedTaskHours(fixture, taskId);
      const secondEntryId = await seedTaskHours(fixture, taskId, { date: nextDate, hours: 2.5 });
      const otherEntryId = await seedTaskHours(fixture, otherTaskId);

      const saved = await setTask(taskInput(fixture, { programId, category: 'marketing' }), firstStaff.auth, taskId);

      expect(saved).toMatchObject({ id: taskId, category: 'marketing', hoursLogged: 3.5 });
      const entries = await sql`
        SELECT id, task_id, category, date, hours::double precision, program_id, cycle_id, note
        FROM time_entries
        WHERE id IN ${sql([firstEntryId, secondEntryId, otherEntryId])}
      `;
      const details = { programId, cycleId, note: 'Worked on task' };
      expect(entries).toEqual(expect.arrayContaining([
        { ...details, id: firstEntryId, taskId, category: 'marketing', date, hours: 1 },
        { ...details, id: secondEntryId, taskId, category: 'marketing', date: nextDate, hours: 2.5 },
        { ...details, id: otherEntryId, taskId: otherTaskId, category: 'outreach', date, hours: 1 },
      ]));

      const audits = await sql`
        SELECT transaction_id, table_name, record_id, old_data->>'category' AS previous_category,
          new_data->>'category' AS category
        FROM audit_log
        WHERE user_id = ${firstStaff.userId} AND action = 'UPDATE'
      `;
      const change = { previousCategory: 'outreach', category: 'marketing', transactionId: expect.any(String) };
      expect(audits).toHaveLength(3);
      expect(audits).toEqual(expect.arrayContaining([
        { ...change, tableName: 'tasks', recordId: taskId },
        { ...change, tableName: 'time_entries', recordId: firstEntryId },
        { ...change, tableName: 'time_entries', recordId: secondEntryId },
      ]));
      expect(new Set(audits.map(audit => audit.transactionId)).size).toBe(1);
    });

    it('requires an assignee at the database boundary', async () => {
      await expect(sql`
        INSERT INTO tasks (title, category, state, start_date, due_date)
        VALUES ('Ownerless task', 'outreach', 'open', ${fixture.date}, ${fixture.date})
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
        ...updated, startDate: nextDate, dueDate: nextDate, status: 'upcoming', statusLabel: 'Upcoming',
      });
      await expect(getTask(id, admin.auth)).resolves.toEqual(moved);
    });

    it('allows administrators to reassign an open task before time is logged', async () => {
      const { admin, secondStaff, date } = fixture;
      const id = await seedTask(fixture);

      const reassigned = await updateTaskPlacement(id, {
        startDate: date, dueDate: date, staffId: secondStaff.userId,
      }, admin.auth);

      expect(reassigned).toMatchObject({ staffId: secondStaff.userId, firstName: 'Alex', lastName: 'Smith' });
      await expect(getTask(id, secondStaff.auth)).resolves.toEqual(reassigned);
    });

    it('moves dates after hours are logged, preserving the assignee and linked time', async () => {
      const { admin, firstStaff, secondStaff, programId, date, nextDate } = fixture;
      const id = await seedTask(fixture, { programId, title: 'Create marketing poster', details: 'Prepare the outreach poster' });
      const entryId = await seedTaskHours(fixture, id, { date: nextDate, hours: 2 });
      const [open] = await getOpenTasks(firstStaff.auth, { staffId: firstStaff.userId });
      expect(open).toMatchObject({ id, state: 'open', hoursLogged: 2, loggedHoursByDate: [{ date: nextDate, hours: 2 }] });

      const moved = await updateTaskPlacement(id, { startDate: nextDate, dueDate: nextDate }, admin.auth);

      expect(moved).toMatchObject({
        title: 'Create marketing poster', details: 'Prepare the outreach poster', state: 'open',
        startDate: nextDate, dueDate: nextDate, hoursLogged: 2, loggedHoursByDate: [{ date: nextDate, hours: 2 }],
      });
      await expect(updateTaskPlacement(id, { startDate: date, dueDate: date, staffId: secondStaff.userId }, admin.auth))
        .rejects.toMatchObject({ status: 409, message: 'Only open tasks without logged time can be reassigned' });
      await expect(deleteTask(id, admin.auth))
        .rejects.toMatchObject({ status: 409, message: 'Tasks with logged time cannot be deleted' });
      await expect(getTask(id, admin.auth)).resolves.toEqual(moved);
      expect(await sql`SELECT task_id, staff_id, date FROM time_entries WHERE id = ${entryId}`)
        .toEqual([{ taskId: id, staffId: firstStaff.userId, date: nextDate }]);
    });
  });

  describe('Lifecycle and auditing', () => {
    it.each(['completed', 'cancelled'] as const)('requires a %s task to be reopened before editing or moving it', async state => {
      const { admin, firstStaff, nextDate } = fixture;
      const id = await seedTask(fixture);
      await seedTaskHours(fixture, id);
      await updateTaskState(id, state, firstStaff.auth);

      await expect(setTask(taskInput(fixture), admin.auth, id))
        .rejects.toThrow('Completed or cancelled tasks must be reopened before they can be edited');
      await expect(updateTaskPlacement(id, { startDate: nextDate, dueDate: nextDate }, admin.auth))
        .rejects.toThrow('Completed or cancelled tasks must be reopened before their placement can change');

      await expect(updateTaskState(id, 'open', firstStaff.auth)).resolves.toMatchObject({
        state: 'open', completedAt: null, hoursLogged: 1,
      });
      await expect(setTask(taskInput(fixture, { title: 'Reopened task' }), admin.auth, id))
        .resolves.toMatchObject({ title: 'Reopened task', state: 'open' });
    });

    it('serves cancelled tasks by ID and allows deletion when no hours are linked', async () => {
      const { admin, firstStaff } = fixture;
      const id = await seedTask(fixture);
      const cancelled = await updateTaskState(id, 'cancelled', firstStaff.auth);

      expect(cancelled).toMatchObject({ state: 'cancelled', status: 'cancelled', completedAt: null });
      await expect(getTask(id, firstStaff.auth)).resolves.toEqual(cancelled);

      await deleteTask(id, admin.auth);
      await expect(getTask(id, admin.auth)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('records audit snapshots for saved state changes and deletion', async () => {
      const { admin, firstStaff } = fixture;
      const task = await setTask(taskInput(fixture, { title: 'Audited task' }), admin.auth);

      await expect(updateTaskState(task.id, 'completed', firstStaff.auth)).rejects.toMatchObject({
        status: 409, message: 'Tasks need logged time before they can be completed',
      });
      const entryId = await seedTaskHours(fixture, task.id);
      const completed = await updateTaskState(task.id, 'completed', firstStaff.auth);
      expect(completed).toMatchObject({ state: 'completed', completedAt: expect.anything(), hoursLogged: 1 });
      await expect(deleteTask(task.id, admin.auth)).rejects.toBeInstanceOf(ConflictError);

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
        { action: 'UPDATE', oldState: 'open', newState: 'completed' },
        { action: 'UPDATE', oldState: 'completed', newState: 'open' },
        { action: 'DELETE', oldState: 'open', newState: null },
      ]);
      await expect(getTask(task.id, admin.auth)).rejects.toBeInstanceOf(NotFoundError);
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

    const rows = await getOpenTasks(firstStaff.auth, { staffId: firstStaff.userId });

    expect(rows.map(row => row.id)).toEqual([dueSooner, ...firstTitleIds.sort(), laterTitle]);
  });
});
