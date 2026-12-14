import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { getProgramCycleRowsByKeys } from '../../../programming/programs/services/programCycles/programCycleRowQuery.ts';
import type { sql } from '../../../../common/db/client.ts';
import { ConflictError, InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../../../../common/errors.ts';
import type { SetLeadInput, SignUpLeadInput, UpdateLeadStatusInput } from '../lead.schemas.ts';
import { saveRecord, transaction, upsertRecord } from '../../../../common/services/dataService.ts';
import { setContacts } from '../../../youth/services/youthContactService.ts';
import { getYouthRoleId } from '../../../youth/services/youthService.ts';
import { getLeadRows, type LeadRow } from './leadRowQuery.ts';

const LEAD_CONSTRAINTS: ConstraintErrors = {
  lead_notes_lead_id_fkey: {
    status: 409,
    message: 'Lead cannot be deleted because it has notes',
  },
};

/**
 * Creates or replaces a lead's intake details.
 * @param data - Validated intake fields; omitted notes are stored as null.
 * @param user - Staff user recorded on the save.
 * @param id - Existing lead to replace; omit to create. Unknown IDs are 404; signed-up intake remains editable.
 * @example setLead(data, user, id) // canonical saved lead
 */
export async function setLead(data: SetLeadInput, user: AccessTokenPayload, id?: string) {
  // Save intake while retaining an existing lead's origin and workflow metadata.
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

  return saveRecord({
    operation: 'setLead',
    table: 'leads',
    userId: user.userId,
    id,
    notFound: 'Lead not found',
    read: (trx, leadId) => getLeadRows(trx`lead.id = ${leadId}`, trx),
    write: trx => upsertRecord(trx, 'leads', values, {
      id, createOnly: { submittedByRole: 'staff', origin: 'internal' },
    }),
  });
}

/**
 * Creates an external intake lead inside the caller's transaction.
 * @param data - Validated intake fields supplied by the public form.
 * @param submittedByRole - Public submitter's relationship to the youth.
 * @param trx - Existing transaction owning the public intake workflow.
 * @example await createExternalLead(data, 'parent', trx) // saved external lead
 */
export async function createExternalLead(
  data: SetLeadInput,
  submittedByRole: 'youth' | 'parent' | 'guardian',
  trx: typeof sql,
) {
  // 1. Store the external intake inside the existing transaction.
  const rows = await trx<{ id: string }[]>`
    INSERT INTO leads (
      origin,
      submitted_by_role,
      youth_first_name,
      youth_last_name,
      date_of_birth,
      school,
      contact_phone_number,
      contact_relationship,
      discovery_source,
      notes
    )
    VALUES (
      'external',
      ${submittedByRole},
      ${data.youthFirstName},
      ${data.youthLastName},
      ${data.dateOfBirth},
      ${data.school},
      ${data.contactPhoneNumber},
      ${data.contactRelationship},
      ${data.discoverySource},
      ${data.notes ?? null}
    )
    RETURNING id
  `;
  if (!rows.length) throw new InternalServerError('Lead creation returned no record');

  // 2. Return the complete intake before the caller commits.
  const [created] = await getLeadRows(trx`lead.id = ${rows[0].id}`, trx);
  if (!created) throw new InternalServerError('Saved lead record is unavailable');
  return created;
}

/**
 * Updates an unconverted lead's status.
 * @param id - Lead ID; missing records are 404 and converted records are 409.
 * @param data - Validated destination status.
 * @param userId - Staff user recorded on the update.
 * @example await updateLeadStatus(id, data, userId) // canonical saved lead
 */
export async function updateLeadStatus(id: string, data: UpdateLeadStatusInput, userId: string) {
  return transaction(userId, 'updateLeadStatus', async trx => {
    // 1. Lock the intake row so a concurrent signup cannot convert it mid-change.
    const leads = await trx<LeadRow[]>`
      ${getLeadRows(trx`lead.id = ${id}`, trx)}
      FOR UPDATE OF lead
    `;
    if (!leads.length) throw new NotFoundError('Lead not found');

    const lead = leads[0];

    // 2. Reject status changes after conversion.
    if (lead.status === 'signed_up' || lead.convertedYouthId) {
      throw new ConflictError('Signed-up lead status cannot be changed');
    }

    // 3. Save the requested status and retain its timestamp when unchanged.
    await trx`
      UPDATE leads
      SET status = ${data.status},
        status_updated_at = CASE
          WHEN status = ${data.status} THEN status_updated_at
          ELSE NOW()
        END
      WHERE id = ${id}
    `;
    const [updated] = await getLeadRows(trx`lead.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Updated lead record is unavailable');
    return updated;
  });
}

/**
 * Converts an unconverted intake into a youth profile and optional program enrollment atomically.
 * @param id - Lead ID, locked until conversion completes; missing leads are 404 and invalid states are 409.
 * @param data - Validated birthdate override, optional program/cycle, and note category.
 * @param user - Staff user recorded on the writes and used for permission-gated assignment response data.
 * @returns The converted lead and, when readable, its updated program-cycle row.
 * @example await signUpLead(id, data, user) // { lead, updatedProgramCycle? }
 */
export async function signUpLead(id: string, data: SignUpLeadInput, user: AccessTokenPayload) {
  return transaction(user.userId, 'signUpLead', async trx => {
    // 1. Find and lock the lead.
    const leads = await trx<LeadRow[]>`
      ${getLeadRows(trx`lead.id = ${id}`, trx)}
      FOR UPDATE OF lead
    `;
    if (!leads.length) throw new NotFoundError('Lead not found');

    const lead = leads[0];

    // 2. Require an unconverted lead and an available birthdate.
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
    const users = await trx<{ id: string }[]>`
      INSERT INTO users ${trx({
        firstName: lead.youthFirstName,
        lastName: lead.youthLastName,
        roleId: await getYouthRoleId(trx),
      })}
      RETURNING id
    `;
    if (!users.length) throw new InternalServerError('Youth creation returned no record');
    const youthId = users[0].id;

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

    // 7. Preserve intake notes on the youth profile.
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

    // 10. Mark the intake converted and link its new youth.
    await trx`
      UPDATE leads
      SET status = 'signed_up',
        date_of_birth = ${dateOfBirth},
        converted_youth_id = ${youthId},
        status_updated_at = NOW()
      WHERE id = ${id}
    `;

    // 11. Return the lead and affected rows.
    const [leadRecord] = await getLeadRows(trx`lead.id = ${id}`, trx);
    if (!leadRecord) throw new InternalServerError('Converted lead record is unavailable');
    const [updatedProgramCycle] = data.programId && data.cycleId && user.permissions.includes('read:programs')
      ? await getProgramCycleRowsByKeys(trx, user, [{ programId: data.programId, cycleId: data.cycleId }])
      : [];
    return { lead: leadRecord, ...(updatedProgramCycle ? { updatedProgramCycle } : {}) };
  });
}

/**
 * Deletes an unconverted lead without notes.
 * @param id - Lead ID; missing records are 404, and converted records or leads with notes are 409.
 * @param userId - Staff user recorded on the deletion.
 * @example await deleteLead(id, userId) // { id }
 */
export async function deleteLead(id: string, userId: string) {
  return transaction(userId, 'deleteLead', async trx => {
    // 1. Lock the intake so a concurrent signup cannot convert it mid-delete.
    const rows = await trx<LeadRow[]>`
      ${getLeadRows(trx`lead.id = ${id}`, trx)}
      FOR UPDATE OF lead
    `;
    if (!rows.length) throw new NotFoundError('Lead not found');
    const lead = rows[0];

    // 2. Preserve converted intake history.
    if (lead.status === 'signed_up' || lead.convertedYouthId) {
      throw new ConflictError('Signed-up leads cannot be deleted');
    }

    // 3. Delete the unconverted intake; the notes foreign key keeps a lead that has notes.
    await trx`
      DELETE
      FROM leads
      WHERE id = ${id}
    `;
    return { id };
  }).catch(error => rethrowConstraintError(error, LEAD_CONSTRAINTS));
}
