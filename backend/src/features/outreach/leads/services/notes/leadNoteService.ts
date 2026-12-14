import { sql } from '../../../../../common/db/client.ts';
import { InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../../../../../common/errors.ts';
import type { SetLeadNoteInput } from '../../leadNote.schemas.ts';
import { transaction } from '../../../../../common/services/dataService.ts';

const LEAD_NOTE_CONSTRAINTS: ConstraintErrors = {
  lead_notes_lead_id_fkey: {
    status: 404,
    message: 'Lead not found',
  },
};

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
 * Creates a follow-up note, or replaces one's details when `noteId` is given.
 * @param leadId - Lead that owns the note; the lead foreign key rejects an unknown lead as 404.
 * @param data - Validated note details.
 * @param userId - Staff user recorded on the save.
 * @param noteId - Existing note to replace; a note outside the lead is 404.
 * @example await setLeadNote(leadId, { details: 'Called family.' }, userId) // saved note with author name
 */
export async function setLeadNote(leadId: string, data: SetLeadNoteInput, userId: string, noteId?: string) {
  return transaction(userId, 'setLeadNote', async trx => {
    const [written] = noteId
      ? await trx<{ id: string }[]>`
          UPDATE lead_notes
          SET details = ${data.details}
          WHERE id = ${noteId} AND lead_id = ${leadId}
          RETURNING id
        `
      : await trx<{ id: string }[]>`
          INSERT INTO lead_notes ${trx({ leadId, category: 'follow_up', details: data.details })}
          RETURNING id
        `;
    if (!written) throw new NotFoundError('Lead note not found');

    const note = (await getLeadNotes(leadId, trx)).find(candidate => candidate.id === written.id);
    if (!note) throw new InternalServerError('Saved lead note is unavailable');
    return note;
  }).catch(error => rethrowConstraintError(error, LEAD_NOTE_CONSTRAINTS));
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
