import { sql, type TransactionSql } from '../../../../../common/db/client.ts';
import { NotFoundError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import type { ProgramCycleAssignment, ProgramCycleQuery } from '../contracts/programCycle.schemas.ts';

const ASSIGNMENT_CONSTRAINTS: ConstraintErrors = {
  fk_program_enrollments_assignment: 'Cycle assignment cannot be removed because it has enrollments',
};

const cycleStatus = sql`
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
 * @example getProgramCycleRows(appliedFilters)
 */
function getProgramCycleRows(appliedFilters = sql`TRUE`) {
  return sql<ProgramCycleAssignment[]>`
    SELECT ${programCycleRowColumns}
    ${programCycleRowFrom}
    WHERE p.type = 'youth' AND (${appliedFilters})
  `;
}

/**
 * Lists matching program-cycle summaries.
 * @param user - User whose program access limits the results.
 * @param filterValues - Validated program and cycle selections.
 * @example getProgramCycles(user, filterValues) // newest cycles first
 */
export function getProgramCycles(user: SessionUser, filterValues: ProgramCycleQuery) {
  // 1. Collect the selected filters.
  const filters = [programAccessScope(user, sql`pc.program_id`)];
  if (filterValues.programId) {
    filters.push(sql`pc.program_id = ${filterValues.programId}`);
  }
  if (filterValues.cycleId) {
    filters.push(sql`pc.cycle_id = ${filterValues.cycleId}`);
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
 * Replaces a program's cycle assignments.
 * Removing an assignment with enrollments returns 409.
 * @param programId - Program whose assignments change.
 * @param cycleIds - Complete set of selected cycle IDs.
 * @param user - User whose program access is checked.
 * @example setProgramCycles(programId, [], user) // remove unused assignments
 */
export async function setProgramCycles(programId: string, cycleIds: string[], user: SessionUser) {
  await transaction(user.userId, async trx => {
    // 1. Check access and lock the program.
    await lockAssignmentProgram(trx, programId, user);

    // 2. Save the program assignments; foreign keys reject unknown cycles and assignments still in use.
    await trx`
      DELETE
      FROM program_cycle_assignments
      WHERE program_id = ${programId}
        AND NOT (cycle_id = ANY(${trx.array(cycleIds)}::uuid[]))
    `;
    if (cycleIds.length) {
      await trx`
        INSERT INTO program_cycle_assignments ${trx(cycleIds.map(cycleId => ({
          programId,
          cycleId,
        })))}
        ON CONFLICT (program_id, cycle_id) DO NOTHING
      `;
    }
  }, ASSIGNMENT_CONSTRAINTS);
}

/**
 * Locks an accessible program inside the caller's transaction.
 * @param trx - Transaction holding the lock.
 * @param programId - Program to lock.
 * @param user - User whose access is checked.
 * @example lockAssignmentProgram(trx, programId, user)
 */
export async function lockAssignmentProgram(trx: TransactionSql, programId: string, user: SessionUser) {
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
