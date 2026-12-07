import { sql } from '../../../common/db/client';
import type { Contacts, Users, YouthProfiles } from '../../../common/types/database';
import type { DbRow } from '../../../common/types/db';
import type { YouthQuery } from '../youth.schemas';

export type YouthRow =
  DbRow<Pick<Users, 'id' | 'first_name' | 'last_name' | 'created_at'>> &
  {
    /** Calendar date in YYYY-MM-DD format, or null when unknown. */
    dateOfBirth: string | null;
    schoolId: YouthProfiles['school_id'];
    schoolName: string | null;
    account: { email: string; status: 'invited' | 'active' | 'inactive' } | null;
    activeProgram: { programId: string; program: string } | null;
    addresses: Array<{ id: string; address: string }> | null;
    contacts: Array<DbRow<Pick<Contacts, 'id' | 'phone_number' | 'type'>>> | null;
  };

/**
 * Builds youth profiles for table lists, direct reads, and save responses.
 * @param appliedFilters - Additional SQL conditions using the youth, profile, or school aliases.
 * @param query - Database connection to use; pass trx to read inside an existing transaction.
 * @returns An unexecuted query for matching profiles, including the active program and contacts.
 * @example getYouthRows(sql`youth.id = ${youthId}`) // query for one youth
 */
export function getYouthRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<YouthRow[]>`
    SELECT
      youth.id,
      youth.first_name,
      youth.last_name,
      youth.created_at,

      profile.date_of_birth,
      profile.school_id,

      school.name AS school_name,

      CASE
        WHEN credentials.user_id IS NULL THEN NULL
        ELSE json_build_object(
          'email', credentials.email,
          'status', credentials.status
        )
      END AS account,
      (
        SELECT json_build_object(
          'programId', program.id,
          'program', program.title
        )
        FROM programs program
        WHERE program.enrollment_required = TRUE
          AND EXISTS (
            SELECT 1
            FROM program_enrollments enrollment
            INNER JOIN program_cycles cycle ON cycle.id = enrollment.cycle_id
            WHERE enrollment.program_id = program.id AND enrollment.youth_id = youth.id
              AND enrollment.enrolled_on <= CURRENT_DATE
              AND (enrollment.withdrawn_on IS NULL OR enrollment.withdrawn_on > CURRENT_DATE)
              AND CURRENT_DATE BETWEEN cycle.starts_on AND cycle.ends_on
          )
      ) AS active_program,
      (
        SELECT json_agg(
          json_build_object(
            'id', address.id,
            'address', address.address
          )
        )
        FROM addresses address
        INNER JOIN user_has_addresses address_link ON address_link.address_id = address.id
        WHERE address_link.user_id = youth.id AND address_link.active = true
      ) AS addresses,
      (
        SELECT json_agg(
          json_build_object(
            'id', contact.id,
            'phoneNumber', contact.phone_number,
            'type', contact.type
          )
        )
        FROM contacts contact
        INNER JOIN user_has_contacts contact_link ON contact_link.contact_id = contact.id
        WHERE contact_link.user_id = youth.id AND contact_link.active = true
      ) AS contacts
    FROM users youth
    INNER JOIN youth_profiles profile ON profile.user_id = youth.id
    INNER JOIN user_roles role ON role.id = youth.role_id
    LEFT JOIN schools school ON school.id = profile.school_id
    LEFT JOIN user_credentials credentials ON credentials.user_id = youth.id
    WHERE role.name = 'youth' AND ${appliedFilters}
  `;
}

/**
 * Builds program, cycle, school, and search conditions for the youth profile query.
 * @param filterValues - Selected program, cycle, and school IDs and search text after request validation.
 * @example buildYouthFilters(filterValues) // SQL conditions for canonical youth rows
 */
export function buildYouthFilters(filterValues: YouthQuery) {
  // 1. Collect the selected filters.
  const filters = [];

  if (filterValues.programIds.length || filterValues.cycleIds.length) {
    let enrollmentFilters = sql``;
    let attendanceFilters = sql``;
    if (filterValues.programIds.length) {
      const programIds = sql.array(filterValues.programIds);
      enrollmentFilters = sql`AND enrollment.program_id = ANY(${programIds}::uuid[])`;
      attendanceFilters = sql`AND attendance_program.id = ANY(${programIds}::uuid[])`;
    }
    if (filterValues.cycleIds.length) {
      const cycleIds = sql.array(filterValues.cycleIds);
      enrollmentFilters = sql`${enrollmentFilters} AND enrollment.cycle_id = ANY(${cycleIds}::uuid[])`;
      attendanceFilters = sql`${attendanceFilters} AND program_session.cycle_id = ANY(${cycleIds}::uuid[])`;
    }
    filters.push(sql`(
        EXISTS (
          SELECT 1
          FROM program_enrollments enrollment
          WHERE enrollment.youth_id = profile.user_id
            ${enrollmentFilters}
            AND enrollment.withdrawn_on IS NULL
        )
        OR EXISTS (
          SELECT 1
          FROM attendance_records program_attendance
          INNER JOIN program_sessions program_session ON program_session.id = program_attendance.session_id
          INNER JOIN programs attendance_program ON attendance_program.id = program_session.program_id
          WHERE program_attendance.youth_id = profile.user_id
            AND attendance_program.enrollment_required = FALSE
            ${attendanceFilters}
        )
      )`);
  }

  if (filterValues.schoolIds.length) {
    filters.push(sql`profile.school_id = ANY(${sql.array(filterValues.schoolIds)}::uuid[])`);
  }

  if (filterValues.search) {
    const search = `%${escapeLikePattern(filterValues.search)}%`;
    filters.push(sql`(
        CONCAT_WS(' ', youth.first_name, youth.last_name, school.name) ILIKE ${search} ESCAPE '\\'
        OR EXISTS (
          SELECT 1
          FROM program_enrollments search_enrollment
          INNER JOIN program_cycles search_cycle ON search_cycle.id = search_enrollment.cycle_id
          INNER JOIN programs search_program ON search_program.id = search_enrollment.program_id
          WHERE search_enrollment.youth_id = profile.user_id
            AND CONCAT_WS(' ', search_program.title, search_cycle.title) ILIKE ${search} ESCAPE '\\'
        )
        OR EXISTS (
          SELECT 1
          FROM attendance_records search_attendance
          INNER JOIN program_sessions search_session ON search_session.id = search_attendance.session_id
          INNER JOIN program_cycles search_cycle ON search_cycle.id = search_session.cycle_id
          INNER JOIN programs search_program ON search_program.id = search_session.program_id
          WHERE search_attendance.youth_id = profile.user_id
            AND search_program.enrollment_required = FALSE
            AND CONCAT_WS(' ', search_program.title, search_cycle.title)
              ILIKE ${search} ESCAPE '\\'
        )
      )`);
  }

  // 2. Apply the selected filters.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}

/**
 * Escapes LIKE metacharacters so youth search matches the entered text literally.
 * @param value - Text to match literally, before adding search wildcards.
 * @example escapeLikePattern('100%') // '100\\%'
 */
function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`);
}
