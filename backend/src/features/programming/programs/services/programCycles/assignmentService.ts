import { getYouthRows } from '../../../../youth/services/youthRowQuery.ts';
import type { YouthProfile } from '../../../../../contracts/youth/youth.schemas.ts';
import { sql } from '../../../../../common/db/client.ts';
import { NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds } from './programCycleRowQuery.ts';

const ASSIGNMENT_CONSTRAINTS: ConstraintErrors = {
  fk_program_sessions_assignment: 'Cycle assignment cannot be removed because it has sessions',
  fk_program_enrollments_assignment: 'Cycle assignment cannot be removed because it has enrollments',
  fk_time_entries_program_cycle: 'Cycle assignment cannot be removed because it has logged hours',
};

/**
 * Replaces a program's cycle assignments and returns affected rows.
 * Removing an assignment that sessions, enrollments, or hours use returns 409.
 * @param programId - Program whose assignments change.
 * @param cycleIds - Complete set of selected cycle IDs.
 * @param user - User whose program access is checked.
 * @example setProgramCycles(programId, [], user) // remove unused assignments
 */
export async function setProgramCycles(programId: string, cycleIds: string[], user: AccessTokenPayload) {
  // 1. Check access and lock the program.
  return transaction(user.userId, async trx => {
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
    let updatedYouth: YouthProfile[] = [];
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
  }).catch(error => rethrowConstraintError(error, ASSIGNMENT_CONSTRAINTS));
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
