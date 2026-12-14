import { sql } from '../../../../common/db/client.ts';
import { InternalServerError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from '../../../../common/errors.ts';
import type { SetYouthProfileNoteInput } from '../../youthProfileNote.schemas.ts';
import { transaction } from '../../../../common/services/dataService.ts';

const YOUTH_PROFILE_NOTE_CONSTRAINTS: ConstraintErrors = {
  youth_profile_notes_youth_id_fkey: {
    status: 404,
    message: 'Youth profile not found',
  },
};

/**
 * Lists a youth's profile notes, newest first, with each author's name; an unknown youth has none.
 * @param youthId - Youth whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getYouthProfileNotes(youthId) // [{ id, youthId, category, details, createdByName, ... }]
 */
export function getYouthProfileNotes(youthId: string, query = sql) {
  return query`
    SELECT note.id, note.youth_id, note.category, note.details,
      note.created_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by_name
    FROM youth_profile_notes note
    LEFT JOIN users author ON author.id = note.created_by
    WHERE note.youth_id = ${youthId}
    ORDER BY note.created_at DESC
  `;
}

/**
 * Creates a profile note, or replaces one when `noteId` is given.
 * @param youthId - Youth that owns the note; the profile foreign key rejects an unknown youth as 404.
 * @param data - Validated category and details.
 * @param userId - User recorded on the save.
 * @param noteId - Existing note to replace; a note outside the youth is 404.
 * @example await setYouthProfileNote(youthId, { category: 'general', details: 'Met family.' }, userId) // saved note
 */
export async function setYouthProfileNote(youthId: string, data: SetYouthProfileNoteInput, userId: string, noteId?: string) {
  return transaction(userId, 'setYouthProfileNote', async trx => {
    const [written] = noteId
      ? await trx<{ id: string }[]>`
          UPDATE youth_profile_notes
          SET category = ${data.category}, details = ${data.details}
          WHERE id = ${noteId} AND youth_id = ${youthId}
          RETURNING id
        `
      : await trx<{ id: string }[]>`
          INSERT INTO youth_profile_notes ${trx({ youthId, category: data.category, details: data.details })}
          RETURNING id
        `;
    if (!written) throw new NotFoundError('Profile note not found');

    const note = (await getYouthProfileNotes(youthId, trx)).find(candidate => candidate.id === written.id);
    if (!note) throw new InternalServerError('Saved profile note is unavailable');
    return note;
  }).catch(error => rethrowConstraintError(error, YOUTH_PROFILE_NOTE_CONSTRAINTS));
}

/**
 * Deletes a profile note.
 * @param youthId - Youth that owns the note.
 * @param noteId - Note to delete; a note outside the youth is 404.
 * @param userId - User recorded on the deletion.
 * @example await deleteYouthProfileNote(youthId, noteId, userId)
 */
export async function deleteYouthProfileNote(youthId: string, noteId: string, userId: string) {
  const rows = await transaction(userId, 'deleteYouthProfileNote', trx => trx`
    DELETE FROM youth_profile_notes WHERE id = ${noteId} AND youth_id = ${youthId} RETURNING id
  `);
  if (!rows.length) throw new NotFoundError('Profile note not found');
}
