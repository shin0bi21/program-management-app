import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import { deleteLeadNote, getLeadNotes, setLeadNote } from './leadNote.service.ts';
import { createLead } from '../../common/services/lead.service.ts';

describe('leadNoteService', () => {
  let staffUserId: string;
  const createdLeadIds: string[] = [];

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `lead-note-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUserId = staff.userId;
  });

  afterEach(async () => {
    await sql`DELETE FROM lead_notes WHERE lead_id = ANY(${sql.array(createdLeadIds)}::uuid[])`;
    await sql`DELETE FROM leads WHERE id = ANY(${sql.array(createdLeadIds)}::uuid[])`;
    createdLeadIds.length = 0;
  });

  afterAll(async () => {
    await deleteTestUser(staffUserId);
  });

  it('lists no notes for a lead without them', async () => {
    const lead = await seedLead();
    expect(await getLeadNotes(lead.id)).toEqual([]);
  });

  it('creates, edits, lists, and deletes follow-up notes without changing lead status', async () => {
    const lead = await seedLead();

    const created = await setLeadNote(lead.id, { details: 'Called and left a message.' }, staffUserId);
    expect(created).toEqual(expect.objectContaining({
      leadId: lead.id,
      category: 'follow_up',
      details: 'Called and left a message.',
      createdBy: expect.any(String),
      createdAt: expect.any(String),
    }));

    const edited = await setLeadNote(lead.id, { details: 'Corrected call details.' }, staffUserId, created.id);
    expect(edited).toEqual(expect.objectContaining({
      id: created.id,
      category: 'follow_up',
      details: 'Corrected call details.',
    }));

    const otherLead = await seedLead();
    await expect(setLeadNote(otherLead.id, { details: 'Edited through another lead.' }, staffUserId, created.id))
      .rejects.toBeInstanceOf(NotFoundError);

    expect(await getLeadNotes(lead.id)).toEqual([
      expect.objectContaining({ id: created.id, category: 'follow_up', details: 'Corrected call details.' }),
    ]);

    const [unchangedLead] = await sql<{ status: string }[]>`SELECT status FROM leads WHERE id = ${lead.id}`;
    expect(unchangedLead?.status).toBe('new');

    await deleteLeadNote(lead.id, created.id, staffUserId);
    expect(await getLeadNotes(lead.id)).toEqual([]);

    await expect(deleteLeadNote(lead.id, '00000000-0000-4000-8000-000000000000', staffUserId))
      .rejects.toBeInstanceOf(NotFoundError);
  });

  /** Creates a lead without notes that is removed after the test. */
  async function seedLead() {
    const lead = await createLead({
      youthFirstName: 'Followup',
      youthLastName: 'Prospect',
      dateOfBirth: '2012-01-01',
      school: 'Community School',
      contactPhoneNumber: '416-555-0199',
      contactRelationship: 'guardian',
      discoverySource: 'community_outreach',
      notes: null,
    }, 'guardian');
    createdLeadIds.push(lead.id);
    return lead;
  }
});
