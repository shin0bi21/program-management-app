import { sql } from '../../../../../common/db/client.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import { deleteData, saveData, transaction, upsertRecord } from '../../../../../common/services/dataService.ts';
import type { SetSessionNoteInput } from '../../../../../contracts/programming/sessions/session.schemas.ts';
import { assertSessionRosterYouth } from '../shared/sessionYouthEligibility.ts';

/** Session note with its author's display name and linked youth. */
export interface SessionNoteRow {
  id: string;
  sessionId: string;
  category: SetSessionNoteInput['category'];
  details: string;
  createdAt: Date;
  createdBy: string;
  youth: { youthId: string; firstName: string; lastName: string }[];
}

/**
 * Lists notes and linked youth for an accessible session, newest first.
 * @param sessionId - Session whose notes are requested.
 * @example await getSessionNotes(sessionId) // notes ordered newest first
 */
export function getSessionNotes(sessionId: string) {
  return sql<SessionNoteRow[]>`
    ${getSessionNoteRows(sql`note.session_id = ${sessionId}`)}
    ORDER BY note.created_at DESC
  `;
}

/**
 * Creates a session note or replaces an existing one and its eligible youth links.
 * @param sessionId - Accessible session owning the note.
 * @param data - Validated note category, details, and distinct roster youth IDs.
 * @param userId - User recorded on the save.
 * @param noteId - Existing note to replace; omit to create. A note outside the session is 404.
 * @example await setSessionNote(sessionId, data, userId, noteId) // complete saved note
 */
export async function setSessionNote(
  sessionId: string,
  data: SetSessionNoteInput,
  userId: string,
  noteId?: string,
) {
  return saveData({
    table: 'session_notes',
    userId,
    id: noteId,
    notFound: 'Session note not found',
    read: (trx, id) => getSessionNoteRows(trx`note.id = ${id} AND note.session_id = ${sessionId}`, trx),
    write: async (trx, previous) => {
      // 1. Check the session and ensure linked youth belong to its roster.
      await assertSessionRosterYouth(
        trx,
        sessionId,
        data.youthIds,
        'Session notes can only reference youth in the session roster',
        { lockSession: !previous },
      );

      // 2. Save the note and replace its youth links.
      const written = await upsertRecord(trx, 'session_notes', {
        category: data.category,
        details: data.details,
      }, { id: noteId, createOnly: { sessionId } });

      if (previous) {
        await trx`
          DELETE FROM session_note_has_youth
          WHERE note_id = ${previous.id}
        `;
      }
      if (data.youthIds.length && written[0]) {
        await trx`
          INSERT INTO session_note_has_youth ${trx(data.youthIds.map(youthId => ({
            noteId: written[0].id,
            youthId,
          })))}
        `;
      }
      return written;
    },
  });
}

/**
 * Deletes a note belonging to an accessible session.
 * @param sessionId - Session that owns the note.
 * @param noteId - Note to remove; missing or cross-session targets are 404.
 * @param userId - User recorded on the deletion.
 * @example await deleteSessionNote(sessionId, noteId, userId)
 */
export async function deleteSessionNote(
  sessionId: string,
  noteId: string,
  userId: string,
) {
  await deleteData({
    table: 'session_notes',
    userId,
    id: noteId,
    notFound: 'Session note not found',
    read: (trx, id) => getSessionNoteRows(trx`note.id = ${id} AND note.session_id = ${sessionId}`, trx),
  });
}

/**
 * Removes one youth link without deleting the session note.
 * @param sessionId - Accessible session owning the note.
 * @param noteId - Note whose link changes.
 * @param youthId - Linked youth; missing links are not-found errors.
 * @param userId - User recorded on the change.
 * @example await unlinkYouthFromSessionNote(sessionId, noteId, youthId, userId)
 */
export async function unlinkYouthFromSessionNote(
  sessionId: string,
  noteId: string,
  youthId: string,
  userId: string,
) {
  const unlinked = await transaction(userId, trx => trx`
    DELETE FROM session_note_has_youth link
    USING session_notes note
    WHERE link.note_id = note.id
      AND note.id = ${noteId}
      AND note.session_id = ${sessionId}
      AND link.youth_id = ${youthId}
    RETURNING link.note_id
  `);
  if (!unlinked.length) throw new NotFoundError('Session note youth link not found');
}

/**
 * Builds session note rows with their author name and linked youth.
 * @param appliedFilters - SQL conditions using the note alias.
 * @param query - Database client; pass trx inside a transaction.
 * @example getSessionNoteRows(trx`note.id = ${noteId}`, trx)
 */
function getSessionNoteRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<SessionNoteRow[]>`
    SELECT
      note.id,
      note.session_id,
      note.category,
      note.details,
      note.created_at,

      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by,
      COALESCE(
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'youthId', youth.id,
            'firstName', youth.first_name,
            'lastName', youth.last_name
          )
          ORDER BY youth.first_name, youth.last_name
        ) FILTER (WHERE youth.id IS NOT NULL),
        '[]'::json
      ) AS youth
    FROM session_notes note
    LEFT JOIN users author ON author.id = note.created_by
    LEFT JOIN session_note_has_youth link ON link.note_id = note.id
    LEFT JOIN users youth ON youth.id = link.youth_id
    WHERE ${appliedFilters}
    GROUP BY note.id, author.id
  `;
}
