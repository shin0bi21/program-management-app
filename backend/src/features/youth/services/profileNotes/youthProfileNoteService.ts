import { sql } from '../../../../common/db/client.ts';
import type { SetYouthProfileNoteInput } from '../../../../contracts/youth/youthProfileNote.schemas.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';

/** A youth's profile note with its author's display name. */
interface YouthProfileNoteRow {
  id: string;
  youthId: string;
  category: SetYouthProfileNoteInput['category'];
  details: string;
  createdAt: Date;
  createdBy: string;
}

/**
 * Lists a youth's profile notes, newest first, with each author's name; an unknown youth has none.
 * @param youthId - Youth whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getYouthProfileNotes(youthId) // [{ id, youthId, category, details, createdBy, ... }]
 */
export function getYouthProfileNotes(youthId: string, query = sql) {
  return query<YouthProfileNoteRow[]>`
    SELECT note.id, note.youth_id, note.category, note.details,
      note.created_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by
    FROM youth_profile_notes note
    LEFT JOIN users author ON author.id = note.created_by
    WHERE note.youth_id = ${youthId}
    ORDER BY note.created_at DESC
  `;
}

/**
 * Creates a profile note, or replaces one when `noteId` is given.
 * @param youthId - Youth that owns the note.
 * @param data - Validated category and details.
 * @param userId - User recorded on the save.
 * @param noteId - Existing note to replace; a note outside the youth is 404.
 * @example await setYouthProfileNote(youthId, { category: 'general', details: 'Met family.' }, userId) // saved note
 */
export async function setYouthProfileNote(youthId: string, data: SetYouthProfileNoteInput, userId: string, noteId?: string) {
  return saveData({
    table: 'youth_profile_notes',
    userId,
    id: noteId,
    notFound: 'Profile note not found',
    read: async (trx, id) => (await getYouthProfileNotes(youthId, trx)).filter(note => note.id === id),
    write: trx => upsertRecord(trx, 'youth_profile_notes', { category: data.category, details: data.details }, {
      id: noteId, createOnly: { youthId },
    }),
  });
}

/**
 * Deletes a profile note.
 * @param youthId - Youth that owns the note.
 * @param noteId - Note to delete; a note outside the youth is 404.
 * @param userId - User recorded on the deletion.
 * @example await deleteYouthProfileNote(youthId, noteId, userId)
 */
export async function deleteYouthProfileNote(youthId: string, noteId: string, userId: string) {
  await deleteData({
    table: 'youth_profile_notes',
    userId,
    id: noteId,
    notFound: 'Profile note not found',
    read: async (trx, id) => (await getYouthProfileNotes(youthId, trx)).filter(note => note.id === id),
  });
}
