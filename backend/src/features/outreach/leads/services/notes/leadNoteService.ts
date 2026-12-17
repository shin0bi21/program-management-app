import { sql } from '../../../../../common/db/client.ts';
import type { SetLeadNoteInput } from '../../../../../contracts/outreach/leads/leadNote.schemas.ts';
import { deleteData, saveData, upsertRecord } from '../../../../../common/services/dataService.ts';

/** A lead's note with its author's display name. */
interface LeadNoteRow {
  id: string;
  leadId: string;
  category: string;
  details: string;
  createdAt: Date;
  createdBy: string;
}

/**
 * Lists a lead's follow-up notes, newest first, with each author's name; an unknown lead has none.
 * @param leadId - Lead whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getLeadNotes(leadId) // [{ id, leadId, category, details, createdBy, ... }]
 */
export function getLeadNotes(leadId: string, query = sql) {
  return query<LeadNoteRow[]>`
    SELECT note.id, note.lead_id, note.category, note.details, note.created_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by
    FROM lead_notes note
    LEFT JOIN users author ON author.id = note.created_by
    WHERE note.lead_id = ${leadId}
    ORDER BY note.created_at DESC
  `;
}

/**
 * Creates a follow-up note, or replaces one's details when `noteId` is given.
 * @param leadId - Lead that owns the note.
 * @param data - Validated note details.
 * @param userId - Staff user recorded on the save.
 * @param noteId - Existing note to replace; a note outside the lead is 404.
 * @example await setLeadNote(leadId, { details: 'Called family.' }, userId) // saved note with author name
 */
export async function setLeadNote(leadId: string, data: SetLeadNoteInput, userId: string, noteId?: string) {
  return saveData({
    table: 'lead_notes',
    userId,
    id: noteId,
    notFound: 'Lead note not found',
    read: async (trx, id) => (await getLeadNotes(leadId, trx)).filter(note => note.id === id),
    write: trx => upsertRecord(trx, 'lead_notes', { details: data.details }, {
      id: noteId, createOnly: { leadId, category: 'follow_up' },
    }),
  });
}

/**
 * Deletes a lead note.
 * @param leadId - Lead that owns the note.
 * @param noteId - Note to delete; a note outside the lead is 404.
 * @param userId - Staff user recorded on the deletion.
 * @example await deleteLeadNote(leadId, noteId, userId) // { id: noteId }
 */
export async function deleteLeadNote(leadId: string, noteId: string, userId: string) {
  await deleteData({
    table: 'lead_notes',
    userId,
    id: noteId,
    notFound: 'Lead note not found',
    read: async (trx, id) => (await getLeadNotes(leadId, trx)).filter(note => note.id === id),
  });
  return { id: noteId };
}
