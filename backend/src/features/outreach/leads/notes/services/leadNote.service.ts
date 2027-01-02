import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import type { LeadNote, SetLeadNoteInput } from '../contracts/leadNote.schemas.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';

const LEAD_NOTE_TABLE = 'lead_notes';
const LEAD_NOTE_NOT_FOUND = 'Lead note not found';

/**
 * Lists a lead's follow-up notes, newest first, with each author's name; an unknown lead has none.
 * @param leadId - Lead whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getLeadNotes(leadId) // [{ id, leadId, category, details, createdBy, ... }]
 */
export function getLeadNotes(leadId: string, query: QuerySql = sql) {
  return query<LeadNote[]>`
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
  return transaction(userId, async trx => {
    if (noteId !== undefined) await lockLeadNote(trx, noteId, leadId);

    const values = { details: data.details };
    const row = noteId === undefined
      ? await insertRow(trx, LEAD_NOTE_TABLE, { leadId, category: 'follow_up', ...values })
      : await updateRow(trx, LEAD_NOTE_TABLE, values, noteId);
    return validateRow(
      (await getLeadNotes(leadId, trx)).filter(note => note.id === row.id),
      LEAD_NOTE_TABLE,
    );
  });
}

/**
 * Deletes a lead note.
 * @param leadId - Lead that owns the note.
 * @param noteId - Note to delete; a note outside the lead is 404.
 * @param userId - Staff user recorded on the deletion.
 * @example await deleteLeadNote(leadId, noteId, userId)
 */
export async function deleteLeadNote(leadId: string, noteId: string, userId: string) {
  await transaction(userId, async trx => {
    await lockLeadNote(trx, noteId, leadId);
    await deleteRow(trx, LEAD_NOTE_TABLE, noteId);
  });
}

/**
 * Locks and reads one note belonging to the lead; missing or cross-lead notes are 404.
 * @example const note = await lockLeadNote(trx, noteId, leadId)
 */
function lockLeadNote(trx: TransactionSql, noteId: string, leadId: string) {
  return lockRow(
    trx,
    LEAD_NOTE_TABLE,
    noteId,
    async () => (await getLeadNotes(leadId, trx)).filter(note => note.id === noteId),
    LEAD_NOTE_NOT_FOUND,
  );
}
