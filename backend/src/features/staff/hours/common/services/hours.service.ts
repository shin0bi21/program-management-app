import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import type { ConstraintErrors } from '../../../../../common/errors.ts';
import { staffReadScope, staffWriteScope } from '../../../../../common/policies/staff.policies.ts';
import { cycleOverlapFilter } from '../../../../../common/services/cycleFilter.ts';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import type { Hours, HoursFilters, SetHoursInput, SetHoursPlacementInput } from '../contracts/hours.schemas.ts';

const HOURS_TABLE = 'time_entries';
const HOURS_NOT_FOUND = 'Logged hours not found';
const HOURS_CONSTRAINTS: ConstraintErrors = {
  fk_time_entries_program_category: 'This category is not enabled for the selected program.',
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
 * @returns Complete rows with category labels and numeric hours; storage allows more than 0 and at most 24 hours with two decimal places.
 * @example getHoursRows(user, appliedFilters, trx)
 */
export function getHoursRows(user: AccessTokenPayload, appliedFilters = sql`TRUE`, query: QuerySql = sql) {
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

      staff.first_name,
      staff.last_name,

      program.title AS program,

      cycle.title AS cycle,

      category.name AS category_label
    FROM time_entries entry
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
 * Creates or replaces an hours entry and returns the complete row.
 * @param input - Complete editable entry fields.
 * @param user - User whose access to the current and requested staff members is enforced; another staff member's entry is 404.
 * @param id - Existing entry to replace; omit to create.
 * @example await setHours(input, user, id) // replaces an existing entry
 */
export function setHours(
  input: SetHoursInput,
  user: AccessTokenPayload,
  id?: string,
): Promise<Hours> {
  return transaction(user.userId, async trx => {
    if (id) await lockHours(trx, id, user);

    const row = await setRow(trx, HOURS_TABLE, input, id);
    return validateRow(await getHoursRows(user, trx`entry.id = ${row.id}`, trx), HOURS_TABLE);
  }, HOURS_CONSTRAINTS);
}

/**
 * Moves an hours entry to a new date without overwriting its other fields.
 * @param id - Entry to move.
 * @param input - Destination business date.
 * @param user - User whose write access is enforced; another staff member's entry is 404.
 * @example await setHoursPlacement(id, { date: '2030-03-10' }, user)
 */
export function setHoursPlacement(
  id: Hours['id'],
  input: SetHoursPlacementInput,
  user: AccessTokenPayload,
): Promise<Hours> {
  return transaction(user.userId, async trx => {
    await lockHours(trx, id, user);

    const row = await setRow(trx, HOURS_TABLE, { date: input.date }, id);
    return validateRow(await getHoursRows(user, trx`entry.id = ${row.id}`, trx), HOURS_TABLE);
  }, HOURS_CONSTRAINTS);
}

/**
 * Deletes an accessible hours entry.
 * @param id - Entry to delete.
 * @param user - User whose write access is enforced; another staff member's entry is 404.
 * @example deleteHours(id, user)
 */
export async function deleteHours(id: Hours['id'], user: AccessTokenPayload) {
  await transaction(user.userId, async trx => {
    await lockHours(trx, id, user);
    await deleteRow(trx, HOURS_TABLE, id);
  }, HOURS_CONSTRAINTS);
}

/**
 * Locks and reads one hours entry within the user's write scope; missing or unwritable rows are 404.
 * @example const entry = await lockHours(trx, id, user)
 */
function lockHours(trx: TransactionSql, id: string, user: AccessTokenPayload) {
  return lockRow(
    trx,
    HOURS_TABLE,
    id,
    () => getHoursRows(user, trx`
      entry.id = ${id}
      AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
    `, trx),
    HOURS_NOT_FOUND,
  );
}
