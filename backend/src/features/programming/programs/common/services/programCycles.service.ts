import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { YouthProfile } from '../../../../youth/common/contracts/youth.schemas.ts';
import { getYouthRows } from '../../../../youth/common/services/youth.service.ts';
import type {
  ProgramCycleAssignment,
  ProgramCycleKey,
  ProgramCycleQuery,
} from '../contracts/programCycle.schemas.ts';

const ASSIGNMENT_CONSTRAINTS: ConstraintErrors = {
  fk_program_enrollments_assignment: 'Cycle assignment cannot be removed because it has enrollments',
};

export const cycleStatus = sql`
  CASE
    WHEN CURRENT_DATE < cycle.starts_on THEN 'upcoming'
    WHEN CURRENT_DATE > cycle.ends_on THEN 'completed'
    ELSE 'active'
  END
`;
export const cycleRowColumns = sql`
  cycle.id,
  cycle.title,
  cycle.starts_on,
  cycle.ends_on,

  ${cycleStatus} AS status
`;

const programCycleRowColumns = sql`
  pc.program_id,

  p.title AS program,
  p.enrollment_required,
  p.min_age,
  p.max_age,

  cycle.id AS cycle_id,
  cycle.title AS cycle,
  cycle.starts_on,
  cycle.ends_on,

  (
    SELECT COUNT(DISTINCT ce.youth_id)::int
    FROM program_enrollments ce
    WHERE ce.program_id = pc.program_id AND ce.cycle_id = pc.cycle_id AND ce.enrolled_on <= CURRENT_DATE
      AND (ce.withdrawn_on IS NULL OR ce.withdrawn_on > CURRENT_DATE)
  ) AS enrolled_count,
  (
    SELECT COUNT(DISTINCT ar.youth_id)::int
    FROM program_sessions cs
    INNER JOIN attendance_records ar ON ar.session_id = cs.id
    WHERE cs.program_id = pc.program_id AND cs.date BETWEEN cycle.starts_on AND cycle.ends_on
      AND ar.status IN ('present', 'late')
  ) AS unique_attendee_count,
  ${cycleStatus} AS status
`;

const programCycleRowFrom = sql`
  FROM program_cycle_assignments pc
  INNER JOIN programs p ON p.id = pc.program_id
  INNER JOIN program_cycles cycle ON cycle.id = pc.cycle_id
`;

/**
 * Builds rows for table and calendar items.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getProgramCycleRows(appliedFilters, trx)
 */
export function getProgramCycleRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<ProgramCycleAssignment[]>`
    SELECT ${programCycleRowColumns}
    ${programCycleRowFrom}
    WHERE p.type = 'youth' AND (${appliedFilters})
  `;
}

/**
 * Lists matching program-cycle summaries.
 * @param user - User whose program access limits scoped results.
 * @param filterValues - Validated program, cycle, and discovery selections.
 * @example listProgramCycles(user, filterValues) // newest cycles first
 */
export function listProgramCycles(user: AccessTokenPayload, filterValues: ProgramCycleQuery) {
  // 1. Collect the selected filters.
  const filters = [];
  if (filterValues.programId) {
    filters.push(sql`pc.program_id = ${filterValues.programId}`);
  }
  if (filterValues.cycleId) {
    filters.push(sql`pc.cycle_id = ${filterValues.cycleId}`);
  }
  if (filterValues.scope !== 'all') {
    filters.push(programAccessScope(user, sql`pc.program_id`));
  }

  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }

  // 2. Load matching program-cycle rows.
  return sql<ProgramCycleAssignment[]>`
    ${getProgramCycleRows(appliedFilters)}
    ORDER BY cycle.starts_on DESC, pc.program_id DESC, pc.cycle_id DESC
  `;
}

/**
 * Matches the selected program-cycle pairs.
 * @param keys - Program and cycle IDs to match.
 * @example programCycleKeysPredicate([]) // matches no rows
 */
function programCycleKeysPredicate(keys: readonly ProgramCycleKey[]) {
  if (!keys.length) return sql`FALSE`;

  return sql`(pc.program_id, pc.cycle_id) IN (
    SELECT *
    FROM UNNEST(${sql.array(keys.map(key => key.programId))}::uuid[], ${sql.array(keys.map(key => key.cycleId))}::uuid[])
  )`;
}

/**
 * Loads accessible rows for selected program-cycle pairs.
 * @param database - Database client for the read.
 * @param user - User requesting the rows.
 * @param keys - Program and cycle IDs to load.
 * @example getProgramCycleRowsByKeys(trx, user, keys)
 */
export function getProgramCycleRowsByKeys(database: QuerySql, user: AccessTokenPayload, keys: readonly ProgramCycleKey[]) {
  if (!keys.length) return Promise.resolve([] as ProgramCycleAssignment[]);

  return database<ProgramCycleAssignment[]>`
    ${getProgramCycleRows(database`
      ${programCycleKeysPredicate(keys)}
      AND ${programAccessScope(user, database`pc.program_id`)}
    `, database)}
    ORDER BY pc.program_id, pc.cycle_id
  `;
}

/**
 * Finds youth linked to the selected program-cycle pairs.
 * @param database - Database client for the read.
 * @param keys - Program and cycle IDs to match.
 * @example getProgramCycleYouthIds(trx, keys)
 */
export async function getProgramCycleYouthIds(database: QuerySql, keys: readonly ProgramCycleKey[]) {
  if (!keys.length) return [];

  const rows = await database<{ id: string }[]>`
    SELECT youth_id AS id
    FROM program_enrollments pc
    WHERE ${programCycleKeysPredicate(keys)}
    UNION
    SELECT attendance.youth_id AS id
    FROM attendance_records attendance
    INNER JOIN program_sessions session ON session.id = attendance.session_id
    INNER JOIN program_cycle_assignments pc ON pc.program_id = session.program_id
    INNER JOIN program_cycles cycle ON cycle.id = pc.cycle_id
    WHERE ${programCycleKeysPredicate(keys)}
      AND session.date BETWEEN cycle.starts_on AND cycle.ends_on
    ORDER BY id
  `;
  return rows.map(row => row.id);
}

/**
 * Replaces a program's cycle assignments and returns affected rows.
 * Removing an assignment with enrollments returns 409.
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
    const current = await trx<ProgramCycleKey[]>`
      SELECT program_id, cycle_id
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
        WHERE program_id = ${programId} AND cycle_id = ${row.cycleId}
      `;
    }
    const created = cycleIds.length ? await trx<ProgramCycleKey[]>`
      INSERT INTO program_cycle_assignments ${trx(cycleIds.map(cycleId => ({
        programId,
        cycleId,
      })))}
      ON CONFLICT (program_id, cycle_id) DO NOTHING
      RETURNING program_id, cycle_id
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
      updatedProgramCycles: user.permissions.includes('read:programs')
        ? await getProgramCycleRowsByKeys(trx, user, keys) : [],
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
export async function lockAssignmentProgram(trx: TransactionSql, programId: string, user: AccessTokenPayload) {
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
