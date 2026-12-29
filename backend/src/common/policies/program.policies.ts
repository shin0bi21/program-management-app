import { sql, type QuerySql, type SqlFragment } from '../db/client.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import type { SessionUser } from '../types/auth.ts';

// Route policies: check the record named in the URL, before the handler runs.

/**
 * Guards `/:programId` routes: the user must reach the program, and it must be an existing youth program.
 * Access comes first, so a program outside the user's reach is 403 whether or not it exists.
 * Program access covers all of its cycles; a cycle in the path only filters data.
 * @example app.get('/:programId/cycles/:cycleId/enrollments', { preHandler: programAccessRouteGuard, ... }, handler)
 */
export async function programAccessRouteGuard({ user, params }: { user: SessionUser; params: { programId: string } }) {
  await assertProgramScope(user, params.programId);

  const programs = await sql`
    SELECT 1
    FROM programs
    WHERE id = ${params.programId}
      AND type = 'youth'
    LIMIT 1
  `;
  if (!programs.length) throw new NotFoundError('Program not found');
}

// Access policies, read and write: one SQL condition on saved rows, limiting which ones a user sees and can change.

/**
 * Limits rows to programs the user can reach, for both reads and writes: their assigned programs,
 * or every program for administrators.
 * @param programId - SQL expression identifying the row's program.
 * @example sql`WHERE ${programAccessScope(user, sql`session.program_id`)}`
 */
export function programAccessScope(user: SessionUser, programId: SqlFragment) {
  if (user.role === 'admin') return sql`TRUE`;

  return sql`
    EXISTS (
      SELECT 1
      FROM user_program_assignments scoped_assignment
      WHERE scoped_assignment.user_id = ${user.userId}
        AND scoped_assignment.program_id = ${programId}
    )
  `;
}

// Save policies: check newly chosen values, inside the save.

/**
 * Checks that the user can reach a newly chosen program.
 * A record keeps its saved program even after the user leaves it.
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
  if (programId === savedProgramId) return;

  await assertProgramScope(user, programId, query);
}

// Helpers: the assignment check behind the route and save policies.

/**
 * Checks the user's reach alone, without revealing whether the program exists.
 * @param query - Database client; pass trx inside a transaction.
 * @example await assertProgramScope(unassignedStaff, programId) // 403 even if the program is missing
 */
async function assertProgramScope(user: SessionUser, programId: string, query: QuerySql = sql) {
  if (user.role === 'admin') return;

  const [scope] = await query<{ allowed: boolean }[]>`
    SELECT ${programAccessScope(user, sql`${programId}::uuid`)} AS allowed
  `;
  if (!scope?.allowed) throw new ForbiddenError('You do not have access to this program');
}
