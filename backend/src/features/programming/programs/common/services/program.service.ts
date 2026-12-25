import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { transaction, setRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { YouthProfile } from '../../../../youth/common/contracts/youth.schemas.ts';
import { getYouthRows } from '../../../../youth/common/services/youth.service.ts';
import type { ProgramTableRow } from '../../table/contracts/programTable.schemas.ts';
import type { Program, SetProgramInput } from '../contracts/program.schemas.ts';
import type { ProgramCycleKey } from '../contracts/programCycle.schemas.ts';
import { getProgramCycleRowsByKeys, getProgramCycleYouthIds } from './programCycles.service.ts';

const PROGRAM_TABLE = 'programs';
const PROGRAM_NOT_FOUND = 'Program not found';
const PROGRAM_CONSTRAINTS: ConstraintErrors = {
  programs_title_key: 'A program with this title already exists',
  program_enrollments_one_program_per_youth: 'Youth can only be enrolled in one program at a time',
  fk_tasks_program_category: 'Cannot remove a category that is already used by existing tasks',
  fk_time_entries_program_category: 'Cannot remove a category that is already used by logged hours',
};

const programRowColumns = sql`
  p.id,
  p.title,
  p.type,
  p.min_age,
  p.max_age,
  p.enrollment_required,
  p.description,
  p.default_day_of_week,
  to_char(p.default_start_time, 'HH24:MI') AS default_start_time,
  to_char(p.default_end_time, 'HH24:MI') AS default_end_time,
  ARRAY(
    SELECT enabled.category_id
    FROM program_has_categories enabled
    INNER JOIN program_categories category ON category.id = enabled.category_id
    WHERE enabled.program_id = p.id
    ORDER BY category.display_order, category.name
  ) AS category_ids
`;

/**
 * Builds complete program rows in the scope supplied by the caller.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getProgramRows(appliedFilters, trx)
 */
export function getProgramRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<ProgramTableRow[]>`
    SELECT ${programRowColumns}
    FROM programs p
    WHERE ${appliedFilters}
  `;
}

/**
 * Lists youth program lookup rows by title, optionally restricted to the user's program scope.
 * @param user - User whose program scope applies when assignedOnly is true.
 * @param assignedOnly - Whether to limit results to programs the user can access.
 * @example await getPrograms(assignedStaff, true) // Only programs assigned to this staff member.
 */
export function getPrograms(user: AccessTokenPayload, assignedOnly = false) {
  // 1. Load matching programs.
  const scope = assignedOnly ? programAccessScope(user, sql`p.id`) : sql`TRUE`;
  return sql<Program[]>`
    ${getProgramRows(sql`p.type = 'youth' AND (${scope})`)}
    ORDER BY title ASC
  `;
}

/**
 * Creates or replaces a youth program; duplicate titles, in any letter case, are 409.
 * The caller must authorize the write.
 * @param data - Validated program settings; the title is trimmed before storage.
 * @param user - User recorded on the save; their read permissions gate the related rows.
 * @param id - Existing program to replace; omit to create. Unknown IDs are 404.
 * @returns The saved program with its cycle and youth rows, for the page to refresh.
 * @example await setProgram({ ...validatedSettings, title: ' Leadership ' }, user) // program.title is 'Leadership'.
 */
export async function setProgram(data: SetProgramInput, user: AccessTokenPayload, id?: string) {
  // 1. Save the program.
  const program = await transaction(user.userId, async trx => {
    let previous: Program | undefined;
    if (id) previous = await lockProgram(trx, id);

    // Before switching whether enrollment is required, lock the cycles holding this program's enrollments, in ID order.
    if (previous && previous.enrollmentRequired !== data.enrollmentRequired) {
      await trx`
        SELECT cycle.id
        FROM program_cycles cycle
        WHERE EXISTS (
          SELECT 1
          FROM program_enrollments enrollment
          WHERE enrollment.program_id = ${previous.id} AND enrollment.cycle_id = cycle.id
        )
        ORDER BY cycle.id
        FOR NO KEY UPDATE
      `;
    }

    // Save the settings. The database rejects a title another program already uses, ignoring letter case.
    const row = await setRow(trx, PROGRAM_TABLE, {
      title: data.title.trim(),
      minAge: data.minAge ?? null,
      maxAge: data.maxAge ?? null,
      enrollmentRequired: data.enrollmentRequired,
      description: data.description ?? null,
      defaultDayOfWeek: data.defaultDayOfWeek,
      defaultStartTime: data.defaultStartTime,
      defaultEndTime: data.defaultEndTime,
    }, id);

    await trx`
      DELETE FROM program_has_categories
      WHERE program_id = ${row.id}
        AND NOT (category_id = ANY(${trx.array(data.categoryIds)}::text[]))
    `;
    await trx`
      INSERT INTO program_has_categories (program_id, category_id)
      SELECT ${row.id}, UNNEST(${trx.array(data.categoryIds)}::text[])
      ON CONFLICT (program_id, category_id) DO NOTHING
    `;

    return validateRow(
      await trx<Program[]>`${getProgramRows(trx`p.id = ${row.id} AND p.type = 'youth'`, trx)}`,
      PROGRAM_TABLE,
    );
  }, PROGRAM_CONSTRAINTS);

  // 2. Return the program with its cycle and youth rows on edit; new programs have none yet.
  if (!id) {
    return { program, updatedProgramCycles: [], updatedYouth: [] };
  }

  const keys = await sql<ProgramCycleKey[]>`
    SELECT program_id, cycle_id
    FROM program_cycle_assignments
    WHERE program_id = ${program.id}
    ORDER BY cycle_id
  `;
  const updatedProgramCycles = user.permissions.includes('read:programs')
    ? await getProgramCycleRowsByKeys(sql, user, keys) : [];
  let updatedYouth: YouthProfile[] = [];
  if (user.permissions.includes('read:youth_profiles')) {
    const youthIds = await getProgramCycleYouthIds(sql, keys);
    updatedYouth = await getYouthRows(sql`youth.id = ANY(${sql.array(youthIds)}::uuid[])`);
  }

  return { program, updatedProgramCycles, updatedYouth };
}

/**
 * Locks and reads one youth program; missing rows are 404.
 * @example const program = await lockProgram(trx, id)
 */
function lockProgram(trx: TransactionSql, id: string) {
  return lockRow(
    trx,
    PROGRAM_TABLE,
    id,
    () => trx<Program[]>`${getProgramRows(trx`p.id = ${id} AND p.type = 'youth'`, trx)}`,
    PROGRAM_NOT_FOUND,
  );
}
