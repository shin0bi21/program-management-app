import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { createLeadNote, deleteLeadNote, getLeadNotes, updateLeadNoteDetails } from './leadNoteService.ts';
import { setLead } from '../leadService.ts';

describe('leadNoteService', () => {
  let staffUser: AccessTokenPayload;

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `lead-note-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUser = {
      userId: staff.userId,
      email: staff.email,
      role: 'staff',
      permissions: ['read:outreach', 'write:outreach'],
      tokenType: 'access',
      iat: 0,
      exp: 0,
      jti: 'lead-note-test',
    };
  });

  afterEach(async () => {
    await sql`DELETE FROM leads WHERE created_by = ${staffUser.userId}`;
  });

  afterAll(async () => {
    await deleteTestUser(staffUser.userId);
  });

  it('returns an empty note list for an existing lead and throws 404 for unknown leads', async () => {
    const lead = await seedLead(staffUser);
    expect(await getLeadNotes(lead.id)).toEqual([]);

    const missingId = '00000000-0000-4000-8000-000000000000';
    await expect(getLeadNotes(missingId)).rejects.toThrow(NotFoundError);
    await expect(createLeadNote(missingId, { details: 'No matching lead.' }, staffUser.userId))
      .rejects.toThrow(NotFoundError);
  });

  it('creates, edits, lists, and deletes follow-up notes with audit snapshots without changing lead status', async () => {
    const lead = await seedLead(staffUser);

    const created = await createLeadNote(lead.id, { details: 'Called and left a message.' }, staffUser.userId);
    expect(created).toEqual(expect.objectContaining({
      leadId: lead.id,
      category: 'follow_up',
      details: 'Called and left a message.',
      createdByName: expect.any(String),
      createdAt: expect.any(Date),
    }));

    const edited = await updateLeadNoteDetails(lead.id, created.id, { details: 'Corrected call details.' }, staffUser.userId);
    expect(edited).toEqual(expect.objectContaining({
      id: created.id,
      category: 'follow_up',
      details: 'Corrected call details.',
    }));

    expect(await getLeadNotes(lead.id)).toEqual([
      expect.objectContaining({ id: created.id, category: 'follow_up', details: 'Corrected call details.' }),
    ]);

    const [unchangedLead] = await sql<{ status: string }[]>`SELECT status FROM leads WHERE id = ${lead.id}`;
    expect(unchangedLead.status).toBe('new');

    expect(await deleteLeadNote(lead.id, created.id, staffUser.userId)).toEqual({ id: created.id });
    expect(await getLeadNotes(lead.id)).toEqual([]);

    const [deleteAudit] = await sql<{
      action: string;
      oldLeadId: string | null;
      oldDetails: string | null;
      newData: unknown;
    }[]>`
      SELECT action, old_data->>'leadId' AS old_lead_id, old_data->>'details' AS old_details, new_data
      FROM audit_log
      WHERE table_name = 'lead_notes' AND record_id = ${created.id} AND action = 'DELETE'
    `;
    expect(deleteAudit).toEqual({
      action: 'DELETE',
      oldLeadId: lead.id,
      oldDetails: 'Corrected call details.',
      newData: null,
    });

    await expect(deleteLeadNote(lead.id, '00000000-0000-4000-8000-000000000000', staffUser.userId))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});

function seedLead(user: AccessTokenPayload) {
  return setLead({
    youthFirstName: 'Followup',
    youthLastName: 'Prospect',
    dateOfBirth: '2012-01-01',
    school: 'Community School',
    contactPhoneNumber: '416-555-0199',
    contactRelationship: 'guardian',
    discoverySource: 'community_outreach',
  }, user);
}
