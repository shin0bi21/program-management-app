import { sql } from '../../../../common/db/client.ts';
import { staffReadScope } from '../../../../common/policies/staff.policies.ts';
import { getMatchingReferenceIds } from '../../../../common/services/referenceOptions.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { HoursTableQuery } from '../../../../contracts/staff/hours/hours.schemas.ts';
import { HOURS_CATEGORY_OPTIONS } from './hoursReferenceData.ts';
import { normalizeSearch } from '../../../../common/utils/normalizeSearch.ts';

export interface HoursRow {
  id: string;
  staffId: string;
  date: string;
  programId: string;
  category:
    | 'session'
    | 'planning_prep'
    | 'meeting'
    | 'accounting'
    | 'marketing'
    | 'outreach'
    | 'maintenance'
    | 'other';
  hours: number;
  note: string;
  sessionId: string | null;

  firstName: string;
  lastName: string;

  program: string;

  cycleId: string;
  cycle: string;
  cycleStartsOn: string;
  cycleEndsOn: string;

  sessionTitle: string | null;

  categoryLabel: string;
  type: 'session' | 'regular';
}

const categoryLabels = Object.fromEntries(HOURS_CATEGORY_OPTIONS.map(option => [option.id, option.name]));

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
  return query<HoursRow[]>`
    SELECT
      entry.id,
      entry.staff_id,
      entry.date,
      entry.program_id,
      entry.category,
      entry.hours::double precision,
      entry.note,
      entry.session_id,

      staff.first_name,
      staff.last_name,

      program.title AS program,

      cycle.id AS cycle_id,
      cycle.title AS cycle,
      cycle.starts_on AS cycle_starts_on,
      cycle.ends_on AS cycle_ends_on,

      session.title AS session_title,

      ${query.json(categoryLabels)}::jsonb ->> entry.category AS category_label,
      CASE
        WHEN entry.session_id IS NOT NULL THEN 'session'
        ELSE 'regular'
      END AS type
    FROM time_entries entry
    INNER JOIN users staff ON staff.id = entry.staff_id
    INNER JOIN programs program ON program.id = entry.program_id
    INNER JOIN program_cycles cycle ON cycle.id = entry.cycle_id
    LEFT JOIN program_sessions session ON session.id = entry.session_id
    WHERE ${staffReadScope(user, query`entry.staff_id`)}
      AND (${appliedFilters})
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param filterValues - Validated staff, category, program, type, cycle, and search selections.
 * @returns Combined SQL restrictions against the canonical hours relationships.
 * @example buildHoursFilters(filterValues) // TRUE when no filters are selected
 */
export function buildHoursFilters(filterValues: Pick<HoursTableQuery, 'staffIds' | 'categories' | 'programIds' | 'types' | 'cycleIds' | 'search'>) {
  // 1. Collect only the selected restrictions.
  const filters = [];
  if (filterValues.staffIds.length) {
    filters.push(sql`entry.staff_id = ANY(${sql.array(filterValues.staffIds)}::uuid[])`);
  }
  if (filterValues.categories.length) {
    filters.push(sql`entry.category::text = ANY(${sql.array(filterValues.categories)}::text[])`);
  }
  if (filterValues.cycleIds.length) {
    filters.push(sql`entry.cycle_id = ANY(${sql.array(filterValues.cycleIds)}::uuid[])`);
  }
  if (filterValues.search) {
    const matchingCategories = getMatchingReferenceIds(HOURS_CATEGORY_OPTIONS, filterValues.search);
    filters.push(sql`(
      ${hoursSearchValue} ILIKE ${normalizeSearch(filterValues.search)} ESCAPE '\\'
      OR entry.category = ANY(${sql.array(matchingCategories)}::text[])
    )`);
  }

  // 2. Filter by selected program IDs.
  if (filterValues.programIds.length) {
    filters.push(sql`entry.program_id = ANY(${sql.array(filterValues.programIds)}::uuid[])`);
  }

  // 3. Filter by the entry's session or regular source.
  if (filterValues.types.length) {
    const entryType = sql`
      CASE
        WHEN entry.session_id IS NOT NULL THEN 'session'
        ELSE 'regular'
      END
    `;
    filters.push(sql`${entryType} = ANY(${sql.array(filterValues.types)}::text[])`);
  }

  // 4. Combine the selected restrictions.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`
      ${appliedFilters}
      AND ${filter}
    `;
  }
  return appliedFilters;
}

/** Searchable hours values shared by calendar and table collection reads. */
const hoursSearchValue = sql`CONCAT_WS(' ',
  staff.first_name,
  staff.last_name,
  program.title,
  cycle.title,
  entry.category::text,
  session.title,
  entry.note,
  entry.date
)`;
