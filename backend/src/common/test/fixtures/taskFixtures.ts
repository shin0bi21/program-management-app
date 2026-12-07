import crypto from 'crypto';
import type { TaskRow } from '../../../features/staff/tasks/services/taskRowQuery.ts';
import type { AccessTokenPayload } from '../../types/auth.ts';
import type { SetTaskInput, TaskListQuery } from '../../../features/staff/tasks/task.schemas.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../db.ts';

type TaskTestUser = Awaited<ReturnType<typeof seedTestUser>> & { auth: AccessTokenPayload };

export interface TaskFixture {
  admin: TaskTestUser;
  firstStaff: TaskTestUser;
  secondStaff: TaskTestUser;
  unrelatedStaff: TaskTestUser;
  manager: TaskTestUser;
  programId: string;
  program: string;
  cycleId: string;
  date: string;
  nextDate: string;
}

export const emptyTaskFilters: Pick<
  TaskListQuery,
  'cycleIds' | 'staffIds' | 'programIds' | 'categories' | 'statuses' | 'search'
> = {
  cycleIds: [], staffIds: [], programIds: [], categories: [], statuses: [], search: '',
};

/**
 * Creates a program, a current cycle, and staff with distinct task scopes.
 * @example await createTaskFixture() // both staff members share a program with the manager
 */
export async function createTaskFixture(): Promise<TaskFixture> {
  const admin = await seedTaskUser({ role: 'admin' });
  const firstStaff = await seedTaskUser({ role: 'staff', firstName: 'Zoe', lastName: 'Wilson' });
  const secondStaff = await seedTaskUser({ role: 'staff', firstName: 'Alex', lastName: 'Smith' });
  const unrelatedStaff = await seedTaskUser({ role: 'staff' });
  const manager = await seedTaskUser({ role: 'project_manager' });
  const [dates] = await sql<Array<{ date: string; nextDate: string; startsOn: string; endsOn: string }>>`
    SELECT
      CURRENT_DATE AS date,
      CURRENT_DATE + 1 AS next_date,
      CURRENT_DATE - 7 AS starts_on,
      CURRENT_DATE + 7 AS ends_on
  `;
  const [program] = await sql<Array<{ id: string; title: string }>>`
    INSERT INTO programs (title, enrollment_required)
    VALUES (${`Tasks ${crypto.randomUUID()}`}, FALSE)
    RETURNING id, title
  `;
  const { cycleId } = await seedTestProgramCycle({ programId: program.id, startsOn: dates.startsOn, endsOn: dates.endsOn });
  await sql`
    INSERT INTO user_program_assignments (user_id, program_id)
    VALUES (${firstStaff.userId}, ${program.id}), (${secondStaff.userId}, ${program.id}), (${manager.userId}, ${program.id})
  `;

  return {
    admin, firstStaff, secondStaff, unrelatedStaff, manager, programId: program.id, program: program.title, cycleId,
    date: dates.date, nextDate: dates.nextDate,
  };
}

/**
 * Removes each case's tasks, linked hours, and audits, including audits for deleted tasks.
 * @example await clearTaskRecords(fixture) // the next case starts without earlier writes
 */
export async function clearTaskRecords(fixture: TaskFixture): Promise<void> {
  const userIds = getTaskFixtureUsers(fixture).map(user => user.userId);
  await sql`DELETE FROM time_entries WHERE staff_id IN ${sql(userIds)}`;
  await sql`DELETE FROM tasks WHERE staff_id IN ${sql(userIds)}`;
  await sql`DELETE FROM audit_log WHERE user_id IN ${sql(userIds)}`;
}

/**
 * Removes suite-owned accounts and relationships after the cases clear their records.
 * @example await deleteTaskFixture(fixture) // removes this suite's program and cycle
 */
export async function deleteTaskFixture(fixture: TaskFixture): Promise<void> {
  await deleteTestProgramCycle(fixture.programId, fixture.cycleId);
  await sql`DELETE FROM programs WHERE id = ${fixture.programId}`;
  for (const user of getTaskFixtureUsers(fixture)) {
    await deleteTestUser(user.userId);
  }
}

/**
 * Supplies a task for the fixture's program and first staff member on the current business date.
 * @example taskInput(fixture, { title: 'Prepare workshop' })
 */
export function taskInput(fixture: TaskFixture, overrides: Partial<SetTaskInput> = {}): SetTaskInput {
  return {
    title: 'Task fixture', details: null, category: 'outreach', programId: fixture.programId,
    staffId: fixture.firstStaff.userId, startDate: fixture.date, dueDate: fixture.date, ...overrides,
  };
}

/**
 * Seeds a task for a read or focused mutation without exercising the create workflow.
 * @example await seedTask(fixture, { title: 'Draft poster', state: 'closed' }) // returns the task ID
 */
export async function seedTask(
  fixture: TaskFixture,
  overrides: Partial<SetTaskInput & Pick<TaskRow, 'state'>> = {},
): Promise<string> {
  const { title, details, category, programId, staffId, startDate, dueDate } = taskInput(fixture, overrides);
  const state = overrides.state ?? 'open';
  const [task] = await sql<Array<{ id: string }>>`
    INSERT INTO tasks (title, details, category, program_id, staff_id, start_date, due_date, state, completed_at, created_by, updated_by)
    VALUES (${title}, ${details}, ${category}, ${programId}, ${staffId}, ${startDate}, ${dueDate}, ${state},
      CASE WHEN ${state} = 'closed' THEN NOW() ELSE NULL END, ${fixture.admin.userId}, ${fixture.admin.userId})
    RETURNING id
  `;

  return task.id;
}

/**
 * Seeds logged time using the task's assignment, program, and category.
 * @example await seedTaskHours(fixture, taskId, { date: fixture.nextDate, hours: 2 })
 */
export async function seedTaskHours(
  fixture: TaskFixture,
  taskId: string,
  { date = fixture.date, hours = 1 }: { date?: string; hours?: number } = {},
): Promise<string> {
  const [entry] = await sql<Array<{ id: string }>>`
    INSERT INTO time_entries (staff_id, program_id, cycle_id, task_id, category, date, hours, note)
    SELECT staff_id, program_id, ${fixture.cycleId}, id, category, ${date}, ${hours}, 'Worked on task'
    FROM tasks
    WHERE id = ${taskId}
    RETURNING id
  `;

  return entry.id;
}

/**
 * Supplies a seeded account and the task identity used for direct service calls.
 * @example await seedTaskUser({ role: 'staff' }) // account with task read and write access
 */
async function seedTaskUser(input: Parameters<typeof seedTestUser>[0]): Promise<TaskTestUser> {
  const user = await seedTestUser(input);
  return {
    ...user,
    auth: {
      userId: user.userId, email: user.email, role: user.role, permissions: ['read:tasks', 'write:tasks'],
      tokenType: 'access', jti: crypto.randomUUID(), iat: 0, exp: 1,
    },
  };
}

/**
 * Lists the accounts owned by the fixture for cleanup.
 * @example getTaskFixtureUsers(fixture).map(user => user.userId)
 */
function getTaskFixtureUsers(fixture: TaskFixture) {
  return [fixture.admin, fixture.firstStaff, fixture.secondStaff, fixture.unrelatedStaff, fixture.manager];
}
