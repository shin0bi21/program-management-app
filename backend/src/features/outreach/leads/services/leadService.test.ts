import { randomUUID } from 'crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../common/test/db.ts';
import { asTransactionSql } from '../../../../common/db/client.ts';
import { ConflictError, NotFoundError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { SetLeadInput } from '../lead.schemas.ts';
import { getProgramCycleRows } from '../../../programming/programs/services/programCycles/programCycleRowQuery.ts';
import * as auditService from '../../../../common/services/auditService.ts';
import { createLeadNote } from './notes/leadNoteService.ts';
import { createExternalLead, deleteLead, setLead, signUpLead, updateLeadStatus } from './leadService.ts';

describe('leadService', () => {
  let staffUser: AccessTokenPayload;
  let eligibleProgramId: string;
  let eligibleProgramName: string;
  let eligibleCycleId: string;
  let otherProgramId: string;
  let otherCycleId: string;
  const createdLeadIds: string[] = [];
  const createdYouthIds: string[] = [];

  const baseInput: SetLeadInput = {
    youthFirstName: 'Event',
    youthLastName: 'Prospect',
    dateOfBirth: birthDateForAge(14),
    school: 'Community School',
    contactPhoneNumber: '416-555-0199',
    contactRelationship: 'guardian',
    discoverySource: 'community_outreach',
    notes: 'Met at a community event',
  };

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `lead-service-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUser = {
      userId: staff.userId,
      email: staff.email,
      role: 'staff',
      permissions: ['read:outreach', 'write:outreach', 'read:programs', 'write:youth_profiles', 'write:enrollments'],
      tokenType: 'access',
      iat: 0,
      exp: 0,
      jti: 'lead-service-test',
    };

    const [program] = await sql<{ id: string; title: string }[]>`
      SELECT id, title
      FROM programs
      WHERE enrollment_required = TRUE
        AND 14 BETWEEN min_age AND max_age
      ORDER BY min_age DESC, max_age ASC, title ASC
      LIMIT 1
    `;
    eligibleProgramId = program.id;
    eligibleProgramName = program.title;
    await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffUser.userId}, ${eligibleProgramId})`;
    ({ cycleId: eligibleCycleId } = await seedTestProgramCycle({
      programId: eligibleProgramId,
      name: `Lead Service Cycle ${Date.now()}`,
    }));

    const [otherProgram] = await sql<{ id: string }[]>`
      INSERT INTO programs (title, enrollment_required)
      VALUES (${`Lead Service Alt ${Date.now()}`}, TRUE)
      RETURNING id
    `;
    otherProgramId = otherProgram.id;
    ({ cycleId: otherCycleId } = await seedTestProgramCycle({
      programId: otherProgramId,
      name: `Lead Service Alt Cycle ${Date.now()}`,
    }));
  });

  afterEach(async () => {
    while (createdYouthIds.length) {
      const youthId = createdYouthIds.pop()!;
      await sql`DELETE FROM program_enrollments WHERE youth_id = ${youthId}`;
      await sql`DELETE FROM users WHERE id = ${youthId}`;
    }
    while (createdLeadIds.length) {
      await sql`DELETE FROM leads WHERE id = ${createdLeadIds.pop()!}`;
    }
    await sql`DELETE FROM leads WHERE created_by = ${staffUser.userId}`;
    await sql`UPDATE programs SET enrollment_required = TRUE WHERE id = ${otherProgramId}`;
  });

  afterAll(async () => {
    await deleteTestProgramCycle(eligibleProgramId, eligibleCycleId);
    await deleteTestProgramCycle(otherProgramId, otherCycleId);
    await sql`DELETE FROM programs WHERE id = ${otherProgramId}`;
    await deleteTestUser(staffUser.userId);
  });

  it('creates an internal lead, preserves metadata across saves, and audits canonical rows', async () => {
    const created = await setLead({ ...baseInput, youthFirstName: 'UpsertIdentity' }, staffUser);
    createdLeadIds.push(created.id);

    expect(created).toEqual(expect.objectContaining({
      origin: 'internal',
      youthFirstName: 'UpsertIdentity',
      youthLastName: 'Prospect',
      status: 'new',
      recommendedProgramId: eligibleProgramId,
      recommendedProgram: eligibleProgramName,
      createdBy: staffUser.userId,
    }));

    const updated = await setLead(
      { ...baseInput, youthFirstName: 'UpsertIdentity', school: 'Clarified School' },
      staffUser,
      created.id,
    );
    expect(updated).toMatchObject({
      id: created.id,
      school: 'Clarified School',
      origin: created.origin,
      status: created.status,
      createdAt: created.createdAt,
      createdBy: staffUser.userId,
      updatedBy: staffUser.userId,
      statusUpdatedAt: created.statusUpdatedAt,
    });

    const audits = await sql<{ action: string; oldData: Record<string, unknown> | null; newData: Record<string, unknown> }[]>`
      SELECT action, old_data, new_data
      FROM audit_log
      WHERE table_name = 'leads' AND record_id = ${created.id}
      ORDER BY created_at, action
    `;
    expect(audits).toEqual([
      { action: 'INSERT', oldData: null, newData: expect.objectContaining({ school: baseInput.school, recommendedProgram: eligibleProgramName }) },
      {
        action: 'UPDATE',
        oldData: expect.objectContaining({ school: baseInput.school, recommendedProgram: eligibleProgramName }),
        newData: expect.objectContaining({ school: 'Clarified School', recommendedProgram: eligibleProgramName }),
      },
    ]);
  });

  it('rejects an unknown lead ID with 404 without creating a lead', async () => {
    const id = randomUUID();
    await expect(setLead(baseInput, staffUser, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await sql`SELECT id FROM leads WHERE id = ${id}`).toHaveLength(0);
  });

  it('rolls back intake when its audit cannot be written', async () => {
    const youthLastName = `AuditRollback-${randomUUID()}`;
    const writeAudit = vi.spyOn(auditService, 'audit').mockRejectedValueOnce(new Error('Audit unavailable'));

    try {
      await expect(setLead({ ...baseInput, youthLastName }, staffUser)).rejects.toThrow('Audit unavailable');
    } finally {
      writeAudit.mockRestore();
    }

    expect(await sql`SELECT id FROM leads WHERE youth_last_name = ${youthLastName}`).toHaveLength(0);
  });

  it.each([11, 20])('accepts age %i before a program assignment', async age => {
    const created = await setLead({ ...baseInput, dateOfBirth: birthDateForAge(age) }, staffUser);
    createdLeadIds.push(created.id);
    expect(created.dateOfBirth).toBe(birthDateForAge(age));
    expect(created.age).toBe(age);
  });

  it.each(['contacted', 'eligible', 'ineligible', 'deferred', 'closed'] as const)(
    'updates an unsigned lead status to %s without creating a note',
    async status => {
      const created = await setLead(baseInput, staffUser);
      createdLeadIds.push(created.id);

      const updated = await updateLeadStatus(created.id, { status }, staffUser.userId);
      expect(updated).toEqual(expect.objectContaining({
        id: created.id,
        status,
        updatedBy: staffUser.userId,
        statusUpdatedAt: expect.any(Date),
      }));

      const [{ count }] = await sql<{ count: number }[]>`
        SELECT COUNT(*)::int AS count FROM lead_notes WHERE lead_id = ${created.id}
      `;
      expect(count).toBe(0);
    },
  );

  it('deletes an unsigned lead along with its follow-up notes', async () => {
    const created = await setLead({ ...baseInput, youthFirstName: 'Delete' }, staffUser);
    const note = await createLeadNote(created.id, { details: 'Delete with parent.' }, staffUser.userId);

    const removed = await deleteLead(created.id, staffUser.userId);
    expect(removed).toEqual({ id: created.id });

    const [{ count }] = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM lead_notes WHERE id = ${note.id}
    `;
    expect(count).toBe(0);
  });

  it('signs up a lead, locks post-signup status/delete/repeat signup, and keeps later intake edits separate from the Youth profile', async () => {
    const created = await setLead(baseInput, staffUser);
    createdLeadIds.push(created.id);

    const result = await signUpLead(created.id, {
      programId: eligibleProgramId,
      cycleId: eligibleCycleId,
      noteCategory: 'preference',
    }, staffUser);
    const youthId = result.lead.convertedYouthId!;
    createdYouthIds.push(youthId);

    expect(result.lead).toEqual(expect.objectContaining({
      id: created.id,
      status: 'signed_up',
      convertedYouthId: youthId,
    }));
    const [expectedCycle] = await getProgramCycleRows(
      sql`pc.program_id = ${eligibleProgramId} AND pc.cycle_id = ${eligibleCycleId}`,
    );
    expect(result.updatedProgramCycle).toEqual(expectedCycle);
    expect(result.updatedProgramCycle?.enrolledCount).toBe(1);

    const [profile] = await sql<{ firstName: string; dateOfBirth: string }[]>`
      SELECT yp.date_of_birth, u.first_name
      FROM youth_profiles yp
      JOIN users u ON u.id = yp.user_id
      WHERE yp.user_id = ${youthId}
    `;
    expect(profile).toEqual({ firstName: baseInput.youthFirstName, dateOfBirth: baseInput.dateOfBirth });

    const [profileNote] = await sql<{ category: string; details: string }[]>`
      SELECT category, details FROM youth_profile_notes WHERE youth_id = ${youthId}
    `;
    expect(profileNote).toEqual({ category: 'preference', details: baseInput.notes });

    const [enrollment] = await sql<{ programId: string; cycleId: string; youthId: string }[]>`
      SELECT program_id, cycle_id, youth_id FROM program_enrollments WHERE youth_id = ${youthId}
    `;
    expect(enrollment).toEqual({ programId: eligibleProgramId, cycleId: eligibleCycleId, youthId });

    const [contact] = await sql<{ phoneNumber: string }[]>`
      SELECT c.phone_number
      FROM contacts c
      JOIN user_has_contacts uhc ON uhc.contact_id = c.id
      WHERE uhc.user_id = ${youthId} AND uhc.active = true
    `;
    expect(contact).toEqual({ phoneNumber: baseInput.contactPhoneNumber });

    await expect(signUpLead(created.id, { programId: null, cycleId: null, noteCategory: 'general' }, staffUser)).rejects.toBeInstanceOf(ConflictError);
    await expect(updateLeadStatus(created.id, { status: 'contacted' }, staffUser.userId)).rejects.toBeInstanceOf(ConflictError);
    await expect(deleteLead(created.id, staffUser.userId)).rejects.toBeInstanceOf(ConflictError);

    const corrections: SetLeadInput = {
      ...baseInput,
      youthFirstName: 'Clarified',
      dateOfBirth: birthDateForAge(13),
      school: 'Clarified School',
    };
    const edited = await setLead(corrections, staffUser, created.id);
    expect(edited).toMatchObject({
      ...corrections,
      id: created.id,
      status: 'signed_up',
      statusUpdatedAt: result.lead.statusUpdatedAt,
      convertedYouthId: youthId,
    });

    const [unchangedYouth] = await sql<{ firstName: string; dateOfBirth: string }[]>`
      SELECT youth.first_name, profile.date_of_birth
      FROM users youth
      INNER JOIN youth_profiles profile ON profile.user_id = youth.id
      WHERE youth.id = ${youthId}
    `;
    expect(unchangedYouth).toEqual({ firstName: baseInput.youthFirstName, dateOfBirth: baseInput.dateOfBirth });

    const [editAudit] = await sql<{ userId: string; oldData: Record<string, unknown>; newData: Record<string, unknown> }[]>`
      SELECT user_id, old_data, new_data
      FROM audit_log
      WHERE table_name = 'leads' AND record_id = ${created.id} AND action = 'UPDATE'
        AND new_data->>'school' = 'Clarified School'
    `;
    expect(editAudit.userId).toBe(staffUser.userId);
    expect(editAudit.oldData).toMatchObject({ status: 'signed_up', convertedYouthId: youthId });
    expect(editAudit.newData).toMatchObject({ school: 'Clarified School', status: 'signed_up', convertedYouthId: youthId });
  });

  it('omits updatedProgramCycle when the user lacks read:programs during signup', async () => {
    const created = await setLead({ ...baseInput, youthFirstName: 'ProjectionPermission' }, staffUser);
    createdLeadIds.push(created.id);

    const limitedUser: AccessTokenPayload = {
      ...staffUser,
      permissions: ['write:outreach', 'write:youth_profiles', 'write:enrollments'],
    };
    const result = await signUpLead(created.id, {
      programId: eligibleProgramId,
      cycleId: eligibleCycleId,
      noteCategory: 'general',
    }, limitedUser);
    createdYouthIds.push(result.lead.convertedYouthId!);

    expect(result.lead).toMatchObject({ id: created.id, status: 'signed_up' });
    expect(result).not.toHaveProperty('updatedProgramCycle');
  });

  it('signs up without enrolling in a program cycle and supports external leads and cross-program enrollment', async () => {
    const optionalLead = await setLead({ ...baseInput, youthFirstName: 'Optional' }, staffUser);
    createdLeadIds.push(optionalLead.id);
    const noEnroll = await signUpLead(optionalLead.id, { programId: null, cycleId: null, noteCategory: 'general' }, staffUser);
    createdYouthIds.push(noEnroll.lead.convertedYouthId!);
    expect(noEnroll).not.toHaveProperty('updatedProgramCycle');
    expect(await sql`SELECT id FROM program_enrollments WHERE youth_id = ${noEnroll.lead.convertedYouthId!}`).toHaveLength(0);

    const external = await sql.begin(tx => createExternalLead({ ...baseInput, youthFirstName: 'External' }, 'guardian', asTransactionSql(tx)));
    createdLeadIds.push(external.id);
    const externalSignedUp = await signUpLead(external.id, { programId: null, cycleId: null, noteCategory: 'general' }, staffUser);
    createdYouthIds.push(externalSignedUp.lead.convertedYouthId!);
    expect(externalSignedUp.lead).toEqual(expect.objectContaining({
      id: external.id,
      recommendedProgramId: eligibleProgramId,
      status: 'signed_up',
    }));

    const crossLead = await setLead({ ...baseInput, youthFirstName: 'CrossProgram' }, staffUser);
    createdLeadIds.push(crossLead.id);
    const crossResult = await signUpLead(crossLead.id, { programId: otherProgramId, cycleId: otherCycleId, noteCategory: 'general' }, staffUser);
    createdYouthIds.push(crossResult.lead.convertedYouthId!);
    expect(crossResult).not.toHaveProperty('updatedProgramCycle');
    const [enrollment] = await sql<{ cycleId: string }[]>`
      SELECT cycle_id FROM program_enrollments WHERE youth_id = ${crossResult.lead.convertedYouthId!}
    `;
    expect(enrollment.cycleId).toBe(otherCycleId);
  });

  it('rechecks enrollment requirement, requires DOB for legacy null leads, and rolls back ineligible age signups', async () => {
    const openAttendanceLead = await setLead({ ...baseInput, youthFirstName: 'CurrentRules' }, staffUser);
    createdLeadIds.push(openAttendanceLead.id);
    await sql`UPDATE programs SET enrollment_required = FALSE WHERE id = ${otherProgramId}`;
    await expect(signUpLead(openAttendanceLead.id, { programId: otherProgramId, cycleId: otherCycleId, noteCategory: 'general' }, staffUser))
      .rejects.toThrow('Open attendance programs do not use enrollment');
    const [untouched] = await sql<{ convertedYouthId: string | null }[]>`
      SELECT converted_youth_id FROM leads WHERE id = ${openAttendanceLead.id}
    `;
    expect(untouched.convertedYouthId).toBeNull();

    const legacyLead = await setLead({ ...baseInput, youthFirstName: 'Legacy' }, staffUser);
    createdLeadIds.push(legacyLead.id);
    await sql`UPDATE leads SET date_of_birth = NULL WHERE id = ${legacyLead.id}`;
    await expect(signUpLead(legacyLead.id, { noteCategory: 'general' }, staffUser)).rejects.toBeInstanceOf(ConflictError);

    const correctedDob = birthDateForAge(25);
    const signedLegacy = await signUpLead(legacyLead.id, { dateOfBirth: correctedDob, noteCategory: 'general' }, staffUser);
    createdYouthIds.push(signedLegacy.lead.convertedYouthId!);
    expect(signedLegacy.lead.dateOfBirth).toBe(correctedDob);
    const [leadAudit] = await sql<{ oldDate: string | null; newDate: string }[]>`
      SELECT old_data->>'dateOfBirth' AS old_date, new_data->>'dateOfBirth' AS new_date
      FROM audit_log
      WHERE table_name = 'leads' AND record_id = ${legacyLead.id}
        AND new_data->>'convertedYouthId' = ${signedLegacy.lead.convertedYouthId!}
    `;
    expect(leadAudit).toEqual({ oldDate: null, newDate: correctedDob });

    const ageRollbackLastName = `AgeRollback-${Date.now()}`;
    const ageLead = await setLead({ ...baseInput, youthLastName: ageRollbackLastName }, staffUser);
    createdLeadIds.push(ageLead.id);
    const [{ count: auditsBefore }] = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM audit_log WHERE user_id = ${staffUser.userId}
    `;
    await expect(signUpLead(ageLead.id, {
      programId: eligibleProgramId,
      cycleId: eligibleCycleId,
      dateOfBirth: birthDateForAge(50),
      noteCategory: 'general',
    }, staffUser)).rejects.toBeInstanceOf(ConflictError);

    const [rolledBackLead] = await sql<{ dateOfBirth: string; status: string; convertedYouthId: string | null }[]>`
      SELECT status, converted_youth_id, date_of_birth FROM leads WHERE id = ${ageLead.id}
    `;
    expect(rolledBackLead).toEqual({ dateOfBirth: baseInput.dateOfBirth, status: 'new', convertedYouthId: null });
    expect(await sql`SELECT id FROM users WHERE last_name = ${ageRollbackLastName}`).toHaveLength(0);
    const [{ count: auditsAfter }] = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM audit_log WHERE user_id = ${staffUser.userId}
    `;
    expect(auditsAfter).toBe(auditsBefore);
  });
});

function birthDateForAge(age: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  return `${Number(today.slice(0, 4)) - age}-01-01`;
}
