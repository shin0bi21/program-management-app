import { getYouthRows, type YouthRow } from '../../../../youth/services/youthRowQuery.ts';
import { sql } from '../../../../../common/db/client.ts';
import { ConflictError, NotFoundError, isForeignKeyViolation } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds } from './programCycleRowQuery.ts';

// Records that keep a program's cycle assignment, by the foreign key that rejects its removal.
const ASSIGNMENT_DEPENDENCIES: Record<string, string> = {
  fk_program_sessions_assignment: 'sessions',
  fk_program_enrollments_assignment: 'enrollments',
  fk_time_entries_program_cycle: 'logged hours',
};

/**
 * Replaces a program's cycle assignments and returns affected rows.
 * Unknown cycles are 404; removing an assignment that sessions, enrollments, or hours use is 409.
 * @param programId - Program whose assignments change.
 * @param cycleIds - Complete set of selected cycle IDs.
 * @param user - User whose program access is checked.
 * @example setProgramCycles(programId, [], user) // remove unused assignments
 */
export async function setProgramCycles(programId: string, cycleIds: string[], user: AccessTokenPayload) {
  // 1. Check access and lock the program.
  return transaction(user.userId, 'setProgramCycles', async trx => {
    await lockAssignmentProgram(trx, programId, user);

    // 2. Find the assignments being removed.
    const current = await trx<{ id: string; programId: string; cycleId: string }[]>`
      SELECT id, program_id, cycle_id
      FROM program_cycle_assignments
      WHERE program_id = ${programId}
      ORDER BY cycle_id
      FOR UPDATE
    `;
    const removed = current.filter(row => !cycleIds.includes(row.cycleId));

    // 3. Save the program assignments; foreign keys reject unknown cycles and assignments still in use.
    for (const row of removed) {
      await trx`
        DELETE
        FROM program_cycle_assignments
        WHERE id = ${row.id}
      `;
    }
    const created = cycleIds.length ? await trx<{ id: string; programId: string; cycleId: string }[]>`
      INSERT INTO program_cycle_assignments ${trx(cycleIds.map(cycleId => ({
        programId,
        cycleId,
      })))}
      ON CONFLICT (program_id, cycle_id) DO NOTHING
      RETURNING id, program_id, cycle_id
    ` : [];
    const retained = current.filter(row => cycleIds.includes(row.cycleId));
    const keys = [...retained, ...created];

    // 4. Return the affected rows.
    let updatedYouth: YouthRow[] = [];
    if (user.permissions.includes('read:youth_profiles')) {
      const youthIds = await getProgramCycleYouthIds(trx, keys);
      updatedYouth = await getYouthRows(trx`youth.id = ANY(${trx.array(youthIds)}::uuid[])`, trx);
    }

    return {
      programId,
      cycleIds: keys.map(key => key.cycleId).sort(),
      updatedProgramCycles: user.permissions.includes('read:programs')
        ? await getProgramCycleRowsByKeys(trx, user, keys) : [],
      createdProgramCycles: created,
      removedProgramCycles: removed,
      updatedYouth,
    };
  }).catch(rethrowAssignmentConflict);
}

/**
 * Locks an accessible program inside the caller's transaction.
 * @param trx - Transaction holding the lock.
 * @param programId - Program to lock.
 * @param user - User whose access is checked.
 * @example lockAssignmentProgram(trx, programId, user)
 */
export async function lockAssignmentProgram(trx: typeof sql, programId: string, user: AccessTokenPayload) {
  const programs = await trx`
    SELECT program.id
    FROM programs program
    WHERE program.id = ${programId}
      AND program.type = 'youth'
      AND ${programAccessScope(user, sql`program.id`)}
    FOR UPDATE
  `;
  if (!programs.length) throw new NotFoundError('Program not found');
}

/**
 * Keeps cycle dates stable while changing an enrollment on its program assignment.
 * @param trx - Transaction already holding the program lock, before locking the assignment.
 * @param cycleId - Assigned cycle to lock until the transaction completes.
 * @example await lockAssignmentCycle(trx, cycleId) // program → cycle → assignment
 */
export async function lockAssignmentCycle(trx: typeof sql, cycleId: string) {
  await trx`
    SELECT id
    FROM program_cycles
    WHERE id = ${cycleId}
    FOR NO KEY UPDATE
  `;
}

/**
 * Translates the assignment foreign keys to a 404 for unknown cycles and a 409 naming what keeps a removed
 * assignment. Other failures are rethrown unchanged.
 * @param error - Rejection from the assignment transaction.
 * @example rethrowAssignmentConflict(new Error('offline')) // rethrows that same error
 */
function rethrowAssignmentConflict(error: unknown): never {
  if (isForeignKeyViolation(error, 'program_cycle_assignments_cycle_id_fkey')) {
    throw Object.assign(new NotFoundError('One or more cycles were not found'), { cause: error });
  }
  for (const [constraint, dependency] of Object.entries(ASSIGNMENT_DEPENDENCIES)) {
    if (isForeignKeyViolation(error, constraint)) {
      throw Object.assign(new ConflictError(`This cycle has ${dependency} in this program and cannot be removed`), { cause: error });
    }
  }
  throw error;
}
