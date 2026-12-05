import { sql } from '../../../db/client';
import type { HoursTableQuery } from '../../../validation/hoursSchemas';
import { getMatchingReferenceIds } from '../../shared/referenceOptions';
import { HOURS_CATEGORY_OPTIONS } from './hoursReferenceData';
import { hoursSearchValue } from './hoursRowQuery';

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
      ${hoursSearchValue} ILIKE ${`%${filterValues.search}%`}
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
