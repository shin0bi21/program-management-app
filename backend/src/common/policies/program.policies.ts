import { sql, type QuerySql } from '../db/client.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import type { SessionUser } from '../types/auth.ts';

type SqlFragment = ReturnType<typeof sql>;
type GuardedRequest<Parts> = { user: SessionUser } & Parts;

/**
 * Checks broad program authority: administrators and project managers see every program.
 * @param user - Signed-in user.
 * @example hasGlobalProgramAccess(projectManager) // true
 */
export function hasGlobalProgramAccess(user: SessionUser): boolean {
  return user.role === 'admin' || user.role === 'project_manager';
}

/**
 * Restricts rows to programs the user may reach; other users need a program assignment.
 * @param user - Signed-in user whose role and assignments define the scope.
 * @param programId - SQL expression identifying the row's program.
 * @example sql`WHERE ${programAccessScope(user, sql`session.program_id`)}`
 */
export function programAccessScope(user: SessionUser, programId: SqlFragment) {
  if (hasGlobalProgramAccess(user)) return sql`TRUE`;
  return sql`
    EXISTS (
      SELECT 1 FROM user_program_assignments scoped_assignment
      WHERE scoped_assignment.user_id = ${user.userId}
        AND scoped_assignment.program_id = ${programId}
    )
  `;
}

/**
 * Authorizes the program scope before checking whether the program exists, so denied scope is 403
 * and authorized absence is 404.
 * @param user - Signed-in user.
 * @param programId - Requested youth program.
 * @example await assertProgramAccess(user, programId)
 */
export async function assertProgramAccess(user: SessionUser, programId: string) {
  await assertProgramScope(user, programId);

  const programs = await sql`SELECT 1 FROM programs WHERE id = ${programId} AND type = 'youth' LIMIT 1`;
  if (!programs.length) throw new NotFoundError('Program not found');
}

/**
 * Authorizes the parent program before looking up its cycle assignment.
 * @param user - Signed-in user.
 * @param programId - Requested youth program.
 * @param cycleId - Cycle that must be assigned to the program.
 * @example await assertProgramCycleAccess(assignedStaff, programId, missingCycleId) // 404
 */
export async function assertProgramCycleAccess(user: SessionUser, programId: string, cycleId: string) {
  await assertProgramScope(user, programId);

  const assignments = await sql`
    SELECT 1 FROM program_cycle_assignments assignment
    INNER JOIN programs program ON program.id = assignment.program_id
    WHERE assignment.program_id = ${programId}
      AND assignment.cycle_id = ${cycleId}
      AND program.type = 'youth'
    LIMIT 1
  `;
  if (!assignments.length) throw new NotFoundError('Program cycle not found');
}

/**
 * Route guard for `/:programId/cycles/:cycleId` resources.
 * @example app.get('/:programId/cycles/:cycleId/roster', { preHandler: programCycleGuard, ... }, handler)
 */
export function programCycleGuard(request: GuardedRequest<{ params: { programId: string; cycleId: string } }>) {
  return assertProgramCycleAccess(request.user, request.params.programId, request.params.cycleId);
}

/**
 * Checks the program chosen on a save. A record keeps its saved program even after the user leaves it.
 * @param user - Signed-in user.
 * @param programId - Submitted program.
 * @param savedProgramId - The record's current program; undefined when creating.
 * @param query - The save's open transaction.
 * @example await assertProgramChoice(user, input.programId, previous?.programId, trx) // 403 for a new program the user can't use
 */
export async function assertProgramChoice(
  user: SessionUser,
  programId: string,
  savedProgramId: string | undefined,
  query: QuerySql,
) {
  if (programId !== savedProgramId) await assertProgramScope(user, programId, query);
}

/**
 * Establishes authority from the program assignment without probing whether the program exists.
 * @param user - Signed-in user.
 * @param programId - Requested program.
 * @param query - Database client; pass trx inside a transaction.
 * @example await assertProgramScope(unassignedStaff, programId) // 403 even if the program is missing
 */
async function assertProgramScope(user: SessionUser, programId: string, query: QuerySql = sql) {
  if (hasGlobalProgramAccess(user)) return;

  const [scope] = await query<{ allowed: boolean }[]>`
    SELECT ${programAccessScope(user, sql`${programId}::uuid`)} AS allowed
  `;
  if (!scope?.allowed) throw new ForbiddenError('You do not have access to this program');
}
