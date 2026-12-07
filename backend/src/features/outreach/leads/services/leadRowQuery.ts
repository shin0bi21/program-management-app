import { sql } from '../../../../common/db/client';
import type { ContactType, DiscoverySource, LeadOrigin, LeadStatus, LeadSubmitterRole } from '../../../../common/types/database';
import type { LeadQuery } from '../lead.schemas';

export interface LeadRow {
  id: string;
  youthFirstName: string;
  youthLastName: string;
  submittedByRole: LeadSubmitterRole;
  school: string;
  status: LeadStatus;
  statusUpdatedAt: Date;
  dateOfBirth: string | null;
  contactPhoneNumber: string;
  contactRelationship: ContactType;
  discoverySource: DiscoverySource;
  notes: string | null;
  origin: LeadOrigin;
  convertedYouthId: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;

  age: number | null;
  recommendedProgramId: string | null;
  recommendedProgram: string | null;
}

/**
 * Builds canonical lead rows with current age and the recommended enrollment program.
 * @param appliedFilters - SQL restrictions against lead and recommended_program.
 * @param query - Database client; pass trx inside a transaction.
 * @returns Complete intake rows; unknown DOB leaves age and recommendation null, and no eligible program leaves the recommendation null.
 * @example getLeadRows(sql`lead.id = ${id}`, trx) // one canonical intake row
 */
export function getLeadRows(appliedFilters = sql`TRUE`, query = sql) {
  // 1. Load intake details and the first age-eligible enrollment program.
  const leadAge = query`EXTRACT(YEAR FROM AGE(CURRENT_DATE, lead.date_of_birth))::int`;
  return query<LeadRow[]>`
    SELECT
      lead.id,
      lead.youth_first_name,
      lead.youth_last_name,
      lead.submitted_by_role,
      lead.school,
      lead.status,
      lead.status_updated_at,
      lead.date_of_birth,
      lead.contact_phone_number,
      lead.contact_relationship,
      lead.discovery_source,
      lead.notes,
      lead.origin,
      lead.converted_youth_id,
      lead.created_at,
      lead.updated_at,
      lead.created_by,
      lead.updated_by,

      ${leadAge} AS age,
      recommended_program.id AS recommended_program_id,
      recommended_program.title AS recommended_program
    FROM leads lead
    LEFT JOIN LATERAL (
      SELECT
        program.id,
        program.title
      FROM programs program
      WHERE program.enrollment_required = TRUE
        AND ${leadAge} BETWEEN program.min_age AND program.max_age
      ORDER BY program.min_age DESC, program.max_age ASC, program.title ASC
      LIMIT 1
    ) recommended_program ON TRUE
    WHERE ${appliedFilters}
  `;
}

type LeadFilters = Pick<LeadQuery, 'statuses' | 'programIds' | 'origins' | 'submitterRoles' | 'search'>;

/**
 * Builds filters for table and calendar items.
 * @param filterValues - Validated intake selections; empty selections add no restriction.
 * @returns Combined restrictions against the canonical intake and recommended program.
 * @example buildLeadFilters(filterValues) // matching lead filters
 */
export function buildLeadFilters(filterValues: LeadFilters) {
  // 1. Collect the selected filters.
  const filters = [];
  if (filterValues.statuses.length) {
    filters.push(sql`lead.status = ANY(${sql.array(filterValues.statuses)}::lead_status[])`);
  }
  if (filterValues.programIds.length) {
    filters.push(sql`recommended_program.id = ANY(${sql.array(filterValues.programIds)}::uuid[])`);
  }
  if (filterValues.origins.length) {
    filters.push(sql`lead.origin = ANY(${sql.array(filterValues.origins)}::lead_origin[])`);
  }
  if (filterValues.submitterRoles.length) {
    filters.push(sql`lead.submitted_by_role = ANY(${sql.array(filterValues.submitterRoles)}::lead_submitter_role[])`);
  }
  if (filterValues.search) {
    const search = `%${escapeLikePattern(filterValues.search)}%`;
    filters.push(sql`CONCAT_WS(' ', lead.youth_first_name, lead.youth_last_name, lead.school) ILIKE ${search} ESCAPE '\\'`);
  }

  // 2. Apply the selected filters.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}

/**
 * Escapes special LIKE characters for literal search.
 * @param value - Search text before surrounding wildcards are added.
 * @example escapeLikePattern('name') // 'name'
 */
function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`);
}
