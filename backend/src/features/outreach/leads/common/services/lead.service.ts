import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { getProgramCycleRowsByKeys } from '../../../../programming/programs/common/services/programCycles.service.ts';
import { ConflictError, InternalServerError, NotFoundError, type ConstraintErrors } from '../../../../../common/errors.ts';
import type { Lead, LeadQuery, SetLeadInput, SetLeadStatusInput, SignUpLeadInput } from '../contracts/lead.schemas.ts';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import { getYouthRoleId, setContacts } from '../../../../youth/common/services/youth.service.ts';

const LEAD_TABLE = 'leads';
const LEAD_NOT_FOUND = 'Lead not found';
const LEAD_CONSTRAINTS: ConstraintErrors = {
  lead_notes_lead_id_fkey: 'Lead cannot be deleted because it has notes',
};

/**
 * Creates a lead or replaces its details.
 * @param data - Validated lead fields; omitted notes are stored as null.
 * @param user - Staff user recorded on the save.
 * @param id - Existing lead to replace; omit to create. Unknown IDs are 404; a signed-up lead stays editable.
 * @example setLead(data, user, id) // the saved lead
 */
export async function setLead(data: SetLeadInput, user: AccessTokenPayload, id?: string) {
  // An edit changes only these fields; origin, submitter and status keep their saved values.
  const values = {
    youthFirstName: data.youthFirstName,
    youthLastName: data.youthLastName,
    school: data.school,
    dateOfBirth: data.dateOfBirth,
    contactPhoneNumber: data.contactPhoneNumber,
    contactRelationship: data.contactRelationship,
    discoverySource: data.discoverySource,
    notes: data.notes ?? null,
  };

  return transaction(user.userId, async trx => {
    if (id) await lockLead(trx, id);

    const payload = id
      ? values
      : { ...values, submittedByRole: 'staff' as const, origin: 'internal' as const };
    const row = await setRow(trx, LEAD_TABLE, payload, id);
    return validateRow(await getLeadRows(trx`lead.id = ${row.id}`, trx), LEAD_TABLE);
  });
}

/**
 * Creates a lead from the public form, with no signed-in user.
 * @param data - Validated lead fields from the public form.
 * @param submittedByRole - Public submitter's relationship to the youth.
 * @example await setExternalLead(data, 'parent') // saved external lead
 */
export async function setExternalLead(data: SetLeadInput, submittedByRole: 'youth' | 'parent' | 'guardian') {
  const values = {
    youthFirstName: data.youthFirstName,
    youthLastName: data.youthLastName,
    school: data.school,
    dateOfBirth: data.dateOfBirth,
    contactPhoneNumber: data.contactPhoneNumber,
    contactRelationship: data.contactRelationship,
    discoverySource: data.discoverySource,
    notes: data.notes ?? null,
    submittedByRole,
    origin: 'external' as const,
  };

  return transaction(null, async trx => {
    const row = await setRow(trx, LEAD_TABLE, values);
    return validateRow(await getLeadRows(trx`lead.id = ${row.id}`, trx), LEAD_TABLE);
  });
}

/**
 * Updates the status of a lead that has not signed up.
 * @param id - Lead ID; missing leads are 404 and signed-up leads are 409.
 * @param status - Validated destination status.
 * @param userId - Staff user recorded on the update.
 * @example await setLeadStatus(id, 'contacted', userId) // the saved lead
 */
export async function setLeadStatus(id: string, status: SetLeadStatusInput['status'], userId: string) {
  return transaction(userId, async trx => {
    const previous = await lockLead(trx, id);

    // 1. Reject status changes after sign-up.
    if (previous.status === 'signed_up' || previous.convertedYouthId) {
      throw new ConflictError('Signed-up lead status cannot be changed');
    }

    // 2. Save the status; its timestamp changes only when the status does.
    await trx`
      UPDATE leads
      SET status = ${status},
        status_updated_at = CASE
          WHEN status = ${status} THEN status_updated_at
          ELSE NOW()
        END
      WHERE id = ${id}
    `;

    return validateRow(await getLeadRows(trx`lead.id = ${id}`, trx), LEAD_TABLE);
  });
}

/**
 * Signs up a lead: creates its youth profile and, optionally, a program enrollment in one transaction.
 * @param id - Lead ID, locked until sign-up completes; missing leads are 404 and invalid states are 409.
 * @param data - Validated birthdate override, optional program/cycle, and note category.
 * @param user - Staff user recorded on the writes and used for permission-gated assignment response data.
 * @returns The signed-up lead and, when readable, its updated program-cycle row.
 * @example await signUpLead(id, data, user) // { lead, updatedProgramCycle? }
 */
export async function signUpLead(id: string, data: SignUpLeadInput, user: AccessTokenPayload) {
  return transaction(user.userId, async trx => {
    // 1. Find and lock the lead.
    const [lead] = await trx<Lead[]>`
      ${getLeadRows(trx`lead.id = ${id}`, trx)}
      FOR UPDATE OF lead
    `;
    if (!lead) throw new NotFoundError('Lead not found');

    // 2. Require a lead that has not signed up and has a birthdate.
    if (lead.status === 'signed_up' || lead.convertedYouthId) {
      throw new ConflictError('Lead has already been signed up');
    }
    const dateOfBirth = data.dateOfBirth ?? lead.dateOfBirth;
    if (!dateOfBirth) {
      throw new ConflictError('Date of birth is required before signing up this lead');
    }

    // 3. Lock and validate the optional destination enrollment.
    if (data.programId && data.cycleId) {
      // Lead conversion may enroll in an eligible program outside the user’s assigned programs.
      await trx`
        SELECT id
        FROM programs
        WHERE id = ${data.programId}
        FOR UPDATE
      `;

      const [programCycle] = await trx<{
        enrollmentRequired: boolean;
        minAge: number | null;
        maxAge: number | null;
        age: number;
      }[]>`
        SELECT
          p.enrollment_required,
          p.min_age,
          p.max_age,

          EXTRACT(YEAR FROM AGE(CURRENT_DATE, ${dateOfBirth}::date))::int AS age
        FROM program_cycle_assignments pc
        INNER JOIN program_cycles cycle ON cycle.id = pc.cycle_id
        INNER JOIN programs p ON p.id = pc.program_id
        WHERE pc.program_id = ${data.programId} AND pc.cycle_id = ${data.cycleId}
          AND p.type = 'youth'
          AND CURRENT_DATE <= cycle.ends_on
        FOR UPDATE OF pc
      `;
      if (!programCycle) throw new ConflictError('Selected program cycle is unavailable');
      if (!programCycle.enrollmentRequired) {
        throw new ConflictError('Open attendance programs do not use enrollment');
      }
      const outsideAgeRange = (programCycle.minAge !== null && programCycle.age < programCycle.minAge)
        || (programCycle.maxAge !== null && programCycle.age > programCycle.maxAge);
      if (outsideAgeRange) {
        throw new ConflictError('Lead does not meet this program age range');
      }
    }

    // 4. Create the youth identity.
    const [createdUser] = await trx<{ id: string }[]>`
      INSERT INTO users ${trx({
        firstName: lead.youthFirstName,
        lastName: lead.youthLastName,
        roleId: await getYouthRoleId(trx),
      })}
      RETURNING id
    `;
    if (!createdUser) throw new InternalServerError('Youth creation returned no record');
    const youthId = createdUser.id;

    // 5. Resolve a matching school without creating a new lookup.
    const schools = await trx<{ id: string }[]>`
      SELECT id
      FROM schools
      WHERE LOWER(name) = LOWER(${lead.school})
      LIMIT 1
    `;
    const schoolId = schools[0]?.id ?? null;

    // 6. Create the youth profile.
    await trx`
      INSERT INTO youth_profiles ${trx({
        userId: youthId,
        dateOfBirth,
        schoolId,
      })}
    `;

    // 7. Copy the lead's notes to a youth profile note.
    if (lead.notes?.trim()) {
      await trx`
        INSERT INTO youth_profile_notes ${trx({
          youthId,
          category: data.noteCategory,
          details: lead.notes.trim(),
        })}
      `;
    }

    // 8. Create the optional program enrollment.
    if (data.programId && data.cycleId) {
      await trx`
        INSERT INTO program_enrollments ${trx({
          programId: data.programId,
          cycleId: data.cycleId,
          youthId,
        })}
      `;
    }

    // 9. Save the lead contact.
    await setContacts(trx, youthId, [{
      phoneNumber: lead.contactPhoneNumber,
      type: lead.contactRelationship,
    }]);

    // 10. Mark the lead signed up and link it to the new youth.
    await trx`
      UPDATE leads
      SET status = 'signed_up',
        date_of_birth = ${dateOfBirth},
        converted_youth_id = ${youthId},
        status_updated_at = NOW()
      WHERE id = ${id}
    `;

    // 11. Return the lead with the cycle row its enrollment changed.
    const [leadRecord] = await getLeadRows(trx`lead.id = ${id}`, trx);
    if (!leadRecord) throw new InternalServerError('Signed-up lead record is unavailable');
    const [updatedProgramCycle] = data.programId && data.cycleId && user.permissions.includes('read:programs')
      ? await getProgramCycleRowsByKeys(trx, user, [{ programId: data.programId, cycleId: data.cycleId }])
      : [];
    return { lead: leadRecord, ...(updatedProgramCycle ? { updatedProgramCycle } : {}) };
  });
}

/**
 * Deletes a lead that has not signed up and has no notes.
 * @param id - Lead ID; missing leads are 404, and signed-up leads or leads with notes are 409.
 * @param userId - Staff user recorded on the deletion.
 * @example await deleteLead(id, userId)
 */
export async function deleteLead(id: string, userId: string) {
  await transaction(userId, async trx => {
    const previous = await lockLead(trx, id);

    // 1. Keep signed-up leads; they record where each youth came from.
    if (previous.status === 'signed_up' || previous.convertedYouthId) {
      throw new ConflictError('Signed-up leads cannot be deleted');
    }

    // 2. Delete the lead. The database rejects this while the lead has notes.
    await deleteRow(trx, LEAD_TABLE, id);
  }, LEAD_CONSTRAINTS);
}

/**
 * Locks and reads one lead; missing rows are 404.
 * @example const lead = await lockLead(trx, id)
 */
function lockLead(trx: TransactionSql, id: string) {
  return lockRow(trx, LEAD_TABLE, id, () => getLeadRows(trx`lead.id = ${id}`, trx), LEAD_NOT_FOUND);
}

/**
 * Builds canonical lead rows with current age and the recommended enrollment program.
 * @param appliedFilters - SQL restrictions against lead and recommended_program.
 * @param query - Database client; pass trx inside a transaction.
 * @returns Complete intake rows; unknown DOB leaves age and recommendation null, and no eligible program leaves the recommendation null.
 * @example getLeadRows(sql`lead.id = ${id}`, trx) // one canonical intake row
 */
export function getLeadRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  // 1. Load intake details and the first age-eligible enrollment program.
  const leadAge = query`EXTRACT(YEAR FROM AGE(CURRENT_DATE, lead.date_of_birth))::int`;
  return query<Lead[]>`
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
    const search = normalizeSearch(filterValues.search);
    filters.push(sql`CONCAT_WS(' ', lead.youth_first_name, lead.youth_last_name, lead.school) ILIKE ${search} ESCAPE '\\'`);
  }

  // 2. Apply the selected filters.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}
