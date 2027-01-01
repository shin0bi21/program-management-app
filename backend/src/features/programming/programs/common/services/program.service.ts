import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { transaction, insertRow, updateRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import type { ProgramTableRow } from '../../table/contracts/programTable.schemas.ts';
import type { Program, SetProgramInput } from '../contracts/program.schemas.ts';

const PROGRAM_TABLE = 'programs';
const PROGRAM_NOT_FOUND = 'Program not found';
const PROGRAM_CONSTRAINTS: ConstraintErrors = {
  programs_title_key: 'A program with this title already exists',
  program_enrollments_one_program_per_youth: 'Youth can only be enrolled in one program at a time',
  fk_tasks_program_category: 'Cannot remove a category that is already used by existing tasks',
  fk_hours_program_category: 'Cannot remove a category that is already used by logged hours',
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
 * Lists youth program lookup rows by title, within the user's program access.
 * @param user - User whose role and assignments define the scope.
 * @example await getPrograms(assignedStaff) // Only programs assigned to this staff member.
 */
export function getPrograms(user: SessionUser) {
  return sql<Program[]>`
    ${getProgramRows(sql`p.type = 'youth' AND ${programAccessScope(user, sql`p.id`)}`)}
    ORDER BY title ASC
  `;
}

/**
 * Creates or replaces a youth program; duplicate titles, in any letter case, are 409.
 * The caller must authorize the write.
 * @param data - Validated program settings; the title is trimmed before storage.
 * @param user - User recorded on the save.
 * @param id - Existing program to replace; omit to create. Unknown IDs are 404.
 * @returns The saved program.
 * @example await setProgram({ ...validatedSettings, title: ' Leadership ' }, user) // program.title is 'Leadership'.
 */
export async function setProgram(data: SetProgramInput, user: SessionUser, id?: string) {
  return transaction(user.userId, async trx => {
    let previous: Program | undefined;
    if (id !== undefined) previous = await lockProgram(trx, id);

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
    const values = {
      title: data.title.trim(),
      minAge: data.minAge ?? null,
      maxAge: data.maxAge ?? null,
      enrollmentRequired: data.enrollmentRequired,
      description: data.description ?? null,
      defaultDayOfWeek: data.defaultDayOfWeek,
      defaultStartTime: data.defaultStartTime,
      defaultEndTime: data.defaultEndTime,
    };
    const row = id === undefined
      ? await insertRow(trx, PROGRAM_TABLE, values)
      : await updateRow(trx, PROGRAM_TABLE, values, id);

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
