import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { ForbiddenError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { assertProgramChoice } from '../../../../../common/policies/program.policies.ts';
import { assertStaffChoice, staffReadScope, staffWriteScope } from '../../../../../common/policies/staff.policies.ts';
import { cycleOverlapFilter } from '../../../../../common/services/cycleFilter.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import type { Hours, HoursFilters, SetHoursInput } from '../contracts/hours.schemas.ts';

const HOURS_TABLE = 'hours';
const HOURS_NOT_FOUND = 'Logged hours not found';
const HOURS_FORBIDDEN = 'You can only change your own hours';
const HOURS_CONSTRAINTS: ConstraintErrors = {
  fk_hours_program_category: 'This category is not enabled for the selected program.',
};

/** Searchable hours values shared by calendar and table collection reads. */
const hoursSearchValue = sql`CONCAT_WS(' ',
  staff.first_name,
  staff.last_name,
  program.title,
  cycle.title,
  entry.category::text,
  category.name,
  entry.note,
  entry.date
)`;

/**
 * Builds canonical hours rows within the user's readable staff scope.
 * @param user - User whose staff scope is always enforced.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @returns Complete rows with category labels, policy-derived write access, and numeric hours; storage allows more than 0 and at most 24 hours with two decimal places.
 * @example getHoursRows(user, appliedFilters, trx)
 */
export function getHoursRows(user: SessionUser, appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  // 1. Build complete hours rows within the user’s staff scope.
  return query<Hours[]>`
    SELECT
      entry.id,
      entry.staff_id,
      entry.date,
      entry.program_id,
      entry.category,
      entry.hours::double precision,
      entry.note,
      entry.created_at,

      staff.first_name,
      staff.last_name,

      program.title AS program,

      cycle.title AS cycle,

      category.name AS category_label,
      ${staffWriteScope(user, query`entry.staff_id`)} AS writable
    FROM hours entry
    INNER JOIN users staff ON staff.id = entry.staff_id
    INNER JOIN programs program ON program.id = entry.program_id
    INNER JOIN program_categories category ON category.id = entry.category
    LEFT JOIN LATERAL (
      SELECT title
      FROM program_cycles
      WHERE entry.date BETWEEN starts_on AND ends_on
      ORDER BY starts_on DESC, id
      LIMIT 1
    ) cycle ON TRUE
    WHERE ${staffReadScope(user, query`entry.staff_id`)}
      AND (${appliedFilters})
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param filterValues - Validated staff, category, program, cycle, and search selections.
 * @returns Combined SQL restrictions against the canonical hours relationships.
 * @example buildHoursFilters(filterValues) // TRUE when no filters are selected
 */
export function buildHoursFilters(filterValues: HoursFilters) {
  // 1. Collect only the selected restrictions.
  const filters = [];
  if (filterValues.staffIds.length) {
    filters.push(sql`entry.staff_id = ANY(${sql.array(filterValues.staffIds)}::uuid[])`);
  }
  if (filterValues.categories.length) {
    filters.push(sql`entry.category::text = ANY(${sql.array(filterValues.categories)}::text[])`);
  }
  if (filterValues.cycleIds.length) {
    filters.push(cycleOverlapFilter(filterValues.cycleIds, sql`entry.date`));
  }
  if (filterValues.search) {
    filters.push(sql`${hoursSearchValue} ILIKE ${normalizeSearch(filterValues.search)} ESCAPE '\\'`);
  }

  // 2. Filter by selected program IDs.
  if (filterValues.programIds.length) {
    filters.push(sql`entry.program_id = ANY(${sql.array(filterValues.programIds)}::uuid[])`);
  }

  // 3. Combine the selected restrictions.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`
      ${appliedFilters}
      AND ${filter}
    `;
  }
  return appliedFilters;
}

/**
 * Creates or updates an hours entry and returns the complete row.
 * @param input - Complete entry fields.
 * @param user - User whose access to the staff members and to a newly chosen program is enforced; an entry they can see but not change is 403.
 * @param id - Existing entry to update; omit to create.
 * @example await setHours(input, user, id) // replaces the entry's saved fields
 */
export function setHours(input: SetHoursInput, user: SessionUser, id?: string): Promise<Hours> {
  return transaction(user.userId, async trx => {
    let previous: Hours | undefined;
    if (id !== undefined) previous = await lockHours(trx, id, user);
    await assertProgramChoice(user, input.programId, previous?.programId, trx);
    await assertStaffChoice(user, input.staffId, previous?.staffId, trx);

    const row = id === undefined
      ? await insertRow(trx, HOURS_TABLE, input)
      : await updateRow(trx, HOURS_TABLE, input, id);
    return validateRow(await getHoursRows(user, trx`entry.id = ${row.id}`, trx), HOURS_TABLE);
  }, HOURS_CONSTRAINTS);
}

/**
 * Deletes an accessible hours entry.
 * @param id - Entry to delete.
 * @param user - User whose write access is enforced; an entry they can see but not change is 403.
 * @example deleteHours(id, user)
 */
export async function deleteHours(id: Hours['id'], user: SessionUser) {
  await transaction(user.userId, async trx => {
    await lockHours(trx, id, user);
    await deleteRow(trx, HOURS_TABLE, id);
  }, HOURS_CONSTRAINTS);
}

/**
 * Locks and reads one hours entry the user may write; missing or unreadable rows are 404, and read-only rows are 403.
 * @example const entry = await lockHours(trx, id, user)
 */
async function lockHours(trx: TransactionSql, id: string, user: SessionUser) {
  const entry = await lockRow(trx, HOURS_TABLE, id, () => getHoursRows(user, trx`entry.id = ${id}`, trx), HOURS_NOT_FOUND);
  if (!entry.writable) throw new ForbiddenError(HOURS_FORBIDDEN);

  return entry;
}
