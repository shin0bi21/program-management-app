import { sql } from '../../../../../common/db/client.ts';
import { InternalServerError, NotFoundError, isForeignKeyViolation } from '../../../../../common/errors.ts';
import type { SetLeadNoteInput, UpdateLeadNoteInput } from '../../leadNote.schemas.ts';
import { transaction } from '../../../../../common/services/dataService.ts';

/**
 * Lists a lead's follow-up notes, newest first, with each author's name; an unknown lead has none.
 * @param leadId - Lead whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getLeadNotes(leadId) // [{ id, leadId, category, details, createdByName, ... }]
 */
export function getLeadNotes(leadId: string, query = sql) {
  return query`
    SELECT note.id, note.lead_id, note.category, note.details, note.created_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by_name
    FROM lead_notes note
    LEFT JOIN users author ON author.id = note.created_by
    WHERE note.lead_id = ${leadId}
    ORDER BY note.created_at DESC
  `;
}

/**
 * Adds a follow-up note to a lead; the lead foreign key rejects an unknown lead as 404.
 * @param leadId - Lead receiving the note.
 * @param data - Validated note details.
 * @param userId - Staff user recorded on the note.
 * @example await createLeadNote(leadId, { details: 'Called family.' }, userId) // saved note with author name
 */
export async function createLeadNote(leadId: string, data: SetLeadNoteInput, userId: string) {
  return transaction(userId, 'createLeadNote', async trx => {
    const [created] = await trx<{ id: string }[]>`
      INSERT INTO lead_notes ${trx({ leadId, category: 'follow_up', details: data.details })}
      RETURNING id
    `;
    const note = (await getLeadNotes(leadId, trx)).find(candidate => candidate.id === created.id);
    if (!note) throw new InternalServerError('Saved lead note is unavailable');
    return note;
  }).catch(error => {
    if (isForeignKeyViolation(error, 'lead_notes_lead_id_fkey')) throw new NotFoundError('Lead not found');
    throw error;
  });
}

/**
 * Replaces a lead note's details.
 * @param leadId - Lead that owns the note.
 * @param noteId - Note to edit; a note outside the lead is 404.
 * @param data - Validated replacement details.
 * @param userId - Staff user recorded on the edit.
 * @example await updateLeadNoteDetails(leadId, noteId, { details: 'Corrected.' }, userId) // saved note
 */
export async function updateLeadNoteDetails(
  leadId: string,
  noteId: string,
  data: UpdateLeadNoteInput,
  userId: string,
) {
  return transaction(userId, 'updateLeadNoteDetails', async trx => {
    const updated = await trx`
      UPDATE lead_notes
      SET details = ${data.details}
      WHERE id = ${noteId} AND lead_id = ${leadId}
      RETURNING id
    `;
    if (!updated.length) throw new NotFoundError('Lead note not found');

    const note = (await getLeadNotes(leadId, trx)).find(candidate => candidate.id === noteId);
    if (!note) throw new InternalServerError('Saved lead note is unavailable');
    return note;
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
  return transaction(userId, 'deleteLeadNote', async trx => {
    const deleted = await trx`
      DELETE FROM lead_notes
      WHERE id = ${noteId} AND lead_id = ${leadId}
      RETURNING id
    `;
    if (!deleted.length) throw new NotFoundError('Lead note not found');
    return { id: noteId };
  });
}
