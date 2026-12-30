import { sql, type QuerySql, type SqlFragment } from '../db/client.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import type { SessionUser } from '../types/auth.ts';

// Route policies: check the record named in the URL, before the handler runs.

/**
 * Guards `/:programId` routes: the program must be a youth program the user can reach; any other is 404.
 * Program access covers all of its cycles; a cycle in the path only filters data.
 * @example app.get('/:programId/cycles/:cycleId/enrollments', { preHandler: programAccessRouteGuard, ... }, handler)
 */
export async function programAccessRouteGuard({ user, params }: { user: SessionUser; params: { programId: string } }) {
  const programs = await sql`
    SELECT 1
    FROM programs program
    WHERE program.id = ${params.programId}
      AND program.type = 'youth'
      AND ${programAccessScope(user, sql`program.id`)}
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
 * Checks that the user can reach a newly chosen program, without revealing whether it exists.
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
  if (user.role === 'admin') return;

  const [scope] = await query<{ allowed: boolean }[]>`
    SELECT ${programAccessScope(user, sql`${programId}::uuid`)} AS allowed
  `;
  if (!scope?.allowed) throw new ForbiddenError('You do not have access to this program');
}
