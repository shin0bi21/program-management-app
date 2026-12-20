import { sql } from '../../../../../common/db/client.ts';
import { staffReadScope, staffWriteScope } from '../../../../../common/policies/staff.policies.ts';
import { deleteData, saveData, upsertRecord } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import { HOURS_CATEGORY_OPTIONS, type CreateHoursInput, type EditHoursInput, type Hours, type HoursFilters } from '../contracts/hours.schemas.ts';

const categoryLabel = referenceLabel(HOURS_CATEGORY_OPTIONS, sql`entry.category`);

/** Searchable hours values shared by calendar and table collection reads. */
const hoursSearchValue = sql`CONCAT_WS(' ',
  staff.first_name,
  staff.last_name,
  program.title,
  cycle.title,
  entry.category::text,
  ${categoryLabel},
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
export function getHoursRows(user: AccessTokenPayload, appliedFilters = sql`TRUE`, query = sql) {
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

      ${categoryLabel} AS category_label
    FROM time_entries entry
    INNER JOIN users staff ON staff.id = entry.staff_id
    INNER JOIN programs program ON program.id = entry.program_id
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
    filters.push(sql`EXISTS (
      SELECT 1
      FROM program_cycles selected_cycle
      WHERE selected_cycle.id = ANY(${sql.array(filterValues.cycleIds)}::uuid[])
        AND entry.date BETWEEN selected_cycle.starts_on AND selected_cycle.ends_on
    )`);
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
 * Saves an hours entry and returns the complete row.
 * @param input - Creation fields or changes to an existing entry. Edits retain omitted fields.
 * @param user - User whose access to the current and requested staff members is enforced; another staff member's entry is 404.
 * @example await setHours({ id, date: '2030-03-10' }, user) // moves an existing entry
 */
export function setHours(input: CreateHoursInput | (EditHoursInput & { id: string }), user: AccessTokenPayload): Promise<Hours> {
  const target = {
    table: 'time_entries',
    userId: user.userId,
    notFound: 'Logged hours not found',
    read: (trx: typeof sql, id: string) => getHoursRows(user, trx`
      entry.id = ${id} AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
    `, trx),
  };

  if ('id' in input) {
    return saveData({
      ...target,
      id: input.id,
      write: (trx, previous) => upsertRecord(trx, 'time_entries', {
        staffId: input.staffId ?? previous.staffId,
        date: input.date ?? previous.date,
        programId: input.programId ?? previous.programId,
        category: input.category ?? previous.category,
        hours: input.hours ?? previous.hours,
        note: input.note ?? previous.note,
      }, { id: input.id }),
    });
  }

  return saveData({ ...target, id: undefined, write: trx => upsertRecord(trx, 'time_entries', input) });
}

/**
 * Deletes an accessible hours entry.
 * @param id - Entry to delete.
 * @param user - User whose write access is enforced; another staff member's entry is 404.
 * @example deleteHours(id, user)
 */
export async function deleteHours(id: Hours['id'], user: AccessTokenPayload) {
  await deleteData({
    table: 'time_entries',
    userId: user.userId,
    id,
    notFound: 'Logged hours not found',
    read: (trx, entryId) => getHoursRows(user, trx`
      entry.id = ${entryId} AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
    `, trx),
  });
}
