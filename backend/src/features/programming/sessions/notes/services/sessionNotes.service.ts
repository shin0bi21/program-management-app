import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import { assertSessionRosterYouth, syncSessionYouthLinks } from '../../common/services/session.service.ts';
import { SESSION_NOTE_CATEGORY_OPTIONS, type SessionNote, type SetSessionNoteInput } from '../contracts/sessionNotes.schemas.ts';

const SESSION_NOTE_TABLE = 'session_notes';
const SESSION_NOTE_NOT_FOUND = 'Session note not found';
const categoryLabel = referenceLabel(SESSION_NOTE_CATEGORY_OPTIONS, sql`note.category`);

/**
 * Lists notes and linked youth for an accessible session, newest first.
 * @param sessionId - Session whose notes are requested.
 * @example await getSessionNotes(sessionId) // notes ordered newest first
 */
export function getSessionNotes(sessionId: string) {
  return sql<SessionNote[]>`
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
  return transaction(userId, async trx => {
    let previous: SessionNote | undefined;
    if (noteId) previous = await lockSessionNote(trx, noteId, sessionId);

    // 1. Validate newly linked youth against the roster (locking the session when creating).
    if (!previous) {
      await assertSessionRosterYouth(
        trx,
        sessionId,
        data.youthIds,
        'Session notes can only reference youth in the session roster',
        { lockSession: true },
      );
    }

    // 2. Save the note and sync its youth links.
    const values = noteId
      ? { category: data.category, details: data.details }
      : { sessionId, category: data.category, details: data.details };
    const row = await setRow(trx, SESSION_NOTE_TABLE, values, noteId);

    if (previous) {
      await syncSessionYouthLinks(
        trx,
        { table: 'session_note_has_youth', parentColumn: 'note_id', parentId: previous.id },
        sessionId,
        previous.youth.map(youth => youth.youthId),
        data.youthIds,
        'Session notes can only reference youth in the session roster',
      );
    } else if (data.youthIds.length) {
      await trx`
        INSERT INTO session_note_has_youth ${trx(data.youthIds.map(youthId => ({
          noteId: row.id,
          youthId,
        })))}
      `;
    }

    return validateRow(
      await getSessionNoteRows(trx`note.id = ${row.id} AND note.session_id = ${sessionId}`, trx),
      SESSION_NOTE_TABLE,
    );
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
  await transaction(userId, async trx => {
    await lockSessionNote(trx, noteId, sessionId);
    await deleteRow(trx, SESSION_NOTE_TABLE, noteId);
  });
}

/**
 * Locks and reads one note belonging to the session; missing or cross-session notes are 404.
 * @example const note = await lockSessionNote(trx, noteId, sessionId)
 */
function lockSessionNote(trx: TransactionSql, noteId: string, sessionId: string) {
  return lockRow(
    trx,
    SESSION_NOTE_TABLE,
    noteId,
    () => getSessionNoteRows(trx`note.id = ${noteId} AND note.session_id = ${sessionId}`, trx),
    SESSION_NOTE_NOT_FOUND,
  );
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
function getSessionNoteRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<SessionNote[]>`
    SELECT
      note.id,
      note.session_id,
      note.category,
      ${categoryLabel} AS category_label,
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
