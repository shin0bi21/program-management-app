import crypto from 'crypto';
import { getYouthRows, type YouthRow } from '../../../../youth/services/youthRowQuery.ts';
import { asTransactionSql, sql } from '../../../../../common/db/client.ts';
import { ConflictError, NotFoundError } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { createRowAudit } from '../../../../../common/services/auditRow.ts';
import { audit } from '../../../../../common/services/auditService.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds } from './programCycleRowQuery.ts';

/**
 * Replaces a program's cycle assignments, audits each added or removed pair, and returns affected rows.
 * @param programId - Program whose assignments change.
 * @param cycleIds - Complete set of selected cycle IDs.
 * @param user - User whose program access is checked.
 * @example setProgramCycles(programId, [], user) // remove unused assignments
 */
export async function setProgramCycles(programId: string, cycleIds: string[], user: AccessTokenPayload) {
  // 1. Check access and lock the program.
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();
    await lockAssignmentProgram(trx, programId, user);

    // 2. Check the selected cycles.
    const cycles = await trx<{ id: string }[]>`
      SELECT id
      FROM program_cycles
      WHERE id = ANY(${sql.array(cycleIds)}::uuid[])
      ORDER BY id
      FOR KEY SHARE
    `;
    if (cycles.length !== cycleIds.length) throw new NotFoundError('One or more cycles were not found');

    // 3. Check assignments being removed.
    const current = await trx<{ id: string; programId: string; cycleId: string }[]>`
      SELECT id, program_id, cycle_id
      FROM program_cycle_assignments
      WHERE program_id = ${programId}
      ORDER BY cycle_id
      FOR UPDATE
    `;
    const removed = current.filter(row => !cycleIds.includes(row.cycleId));
    for (const row of removed) await assertAssignmentUnused(trx, row.programId, row.cycleId);

    // 4. Save the program assignments.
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
        ...createRowAudit(user.userId),
      })))}
      ON CONFLICT (program_id, cycle_id) DO NOTHING
      RETURNING id, program_id, cycle_id
    ` : [];
    for (const row of removed) {
      await audit(trx, user.userId, transactionId, 'program_cycle_assignments', row.id, 'DELETE', { ...row }, null);
    }
    for (const row of created) {
      await audit(trx, user.userId, transactionId, 'program_cycle_assignments', row.id, 'INSERT', null, { ...row });
    }
    const retained = current.filter(row => cycleIds.includes(row.cycleId));
    const keys = [...retained, ...created];

    // 5. Return the affected rows.
    let updatedYouth: YouthRow[] = [];
    if (user.permissions.includes('read:youth_profiles')) {
      const youthIds = await getProgramCycleYouthIds(trx, keys);
      updatedYouth = await getYouthRows(trx`youth.id = ANY(${trx.array(youthIds)}::uuid[])`, trx);
    }

    return {
      programId,
      cycleIds: cycles.map(cycle => cycle.id),
      updatedProgramCycles: user.permissions.includes('read:programs')
        ? await getProgramCycleRowsByKeys(trx, user, keys) : [],
      createdProgramCycles: created,
      removedProgramCycles: removed,
      updatedYouth,
    };
  });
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
 * Rejects removing an assignment with sessions, enrollments, or hours.
 * @param trx - Transaction holding the assignment lock.
 * @param programId - Assigned program.
 * @param cycleId - Assigned cycle.
 * @example assertAssignmentUnused(trx, programId, cycleId) // throws 409 when used
 */
export async function assertAssignmentUnused(trx: typeof sql, programId: string, cycleId: string) {
  // The caller locks the pair, preventing child FK inserts until removal commits.
  const [dependencies] = await trx<{ inUse: boolean }[]>`
    SELECT EXISTS (SELECT 1
    FROM program_sessions
    WHERE program_id = ${programId} AND cycle_id = ${cycleId})
      OR EXISTS (
        SELECT 1
        FROM program_enrollments
        WHERE program_id = ${programId} AND cycle_id = ${cycleId}
      )
      OR EXISTS (
        SELECT 1
        FROM time_entries
        WHERE program_id = ${programId} AND cycle_id = ${cycleId}
      ) AS in_use
  `;
  if (dependencies.inUse) {
    throw new ConflictError('Program assignment cannot be removed because it has sessions, enrollments, or logged hours');
  }
}
