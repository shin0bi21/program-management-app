import { sql, type QuerySql, type TransactionSql } from '../../../../common/db/client.ts';
import { YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS, type SetYouthProfileNoteInput, type YouthProfileNote } from '../contracts/youthProfileNotes.schemas.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from '../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../common/services/referenceOptions.ts';

const PROFILE_NOTE_TABLE = 'youth_profile_notes';
const PROFILE_NOTE_NOT_FOUND = 'Profile note not found';
const categoryLabel = referenceLabel(YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS, sql`note.category`);

/**
 * Lists a youth's profile notes, newest first, with each author's name; an unknown youth has none.
 * @param youthId - Youth whose notes are listed.
 * @param query - Shared client or the caller's existing transaction.
 * @example await getYouthProfileNotes(youthId) // [{ id, youthId, category, details, createdBy, ... }]
 */
export function getYouthProfileNotes(youthId: string, query: QuerySql = sql) {
  return query<YouthProfileNote[]>`
    SELECT note.id, note.youth_id, note.category, ${categoryLabel} AS category_label, note.details,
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
  return transaction(userId, async trx => {
    if (noteId !== undefined) await lockProfileNote(trx, noteId, youthId);

    const values = { category: data.category, details: data.details };
    const row = noteId === undefined
      ? await insertRow(trx, PROFILE_NOTE_TABLE, { youthId, ...values })
      : await updateRow(trx, PROFILE_NOTE_TABLE, values, noteId);
    return validateRow(
      (await getYouthProfileNotes(youthId, trx)).filter(note => note.id === row.id),
      PROFILE_NOTE_TABLE,
    );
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
  await transaction(userId, async trx => {
    await lockProfileNote(trx, noteId, youthId);
    await deleteRow(trx, PROFILE_NOTE_TABLE, noteId);
  });
}

/**
 * Locks and reads one note belonging to the youth; missing or cross-youth notes are 404.
 * @example const note = await lockProfileNote(trx, noteId, youthId)
 */
function lockProfileNote(trx: TransactionSql, noteId: string, youthId: string) {
  return lockRow(
    trx,
    PROFILE_NOTE_TABLE,
    noteId,
    async () => (await getYouthProfileNotes(youthId, trx)).filter(note => note.id === noteId),
    PROFILE_NOTE_NOT_FOUND,
  );
}
