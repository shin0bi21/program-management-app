import { sql } from '../../../../../common/db/client.ts';
import { ConflictError, NotFoundError } from '../../../../../common/errors.ts';
import { transaction } from '../../../../../common/services/dataService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type {
  CreateSessionNoteInput,
  UpdateSessionNoteInput,
} from '../../session.schemas.ts';

/**
 * Lists notes and linked youth for an accessible session.
 * @param sessionId - Session whose notes are requested.
 * @example getSessionNotes(sessionId) // notes ordered newest first
 */
export async function getSessionNotes(sessionId: string) {
  return sql`
    SELECT
      sn.id,
      sn.session_id,
      sn.category,
      sn.details,
      sn.created_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by_name,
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
    FROM session_notes sn
    LEFT JOIN users author ON author.id = sn.created_by
    LEFT JOIN session_note_has_youth sny ON sny.note_id = sn.id
    LEFT JOIN users youth ON youth.id = sny.youth_id
    WHERE sn.session_id = ${sessionId}
    GROUP BY sn.id, author.id
    ORDER BY sn.created_at DESC
  `;
}

/**
 * Creates a note and eligible youth links in one transaction.
 * @param sessionId - Accessible session receiving the note.
 * @param data - Validated note content and roster youth IDs.
 * @param user - User checked for access and recorded as author.
 * @example createSessionNote(sessionId, data, user) // saved note with linked youth
 */
export async function createSessionNote(
  sessionId: string,
  data: CreateSessionNoteInput,
  user: AccessTokenPayload,
) {
  const noteId = await transaction(user.userId, 'createSessionNote', async trx => {
    const sessions = await trx<{ id: string; enrollmentRequired: boolean }[]>`
      SELECT cs.id, p.enrollment_required
      FROM program_sessions cs
      INNER JOIN programs p ON p.id = cs.program_id
      WHERE cs.id = ${sessionId}
      FOR UPDATE OF cs
    `;
    if (!sessions.length) throw new NotFoundError('Session not found');

    await assertYouthEligibility(
      trx,
      sessionId,
      sessions[0].enrollmentRequired,
      data.youthIds,
    );

    const notes = await trx<{ id: string }[]>`
      INSERT INTO session_notes ${trx({
        sessionId,
        category: data.category,
        details: data.details,
      })}
      RETURNING id
    `;

    if (data.youthIds.length) {
      await trx`
        INSERT INTO session_note_has_youth ${trx(data.youthIds.map(youthId => ({
          noteId: notes[0].id,
          youthId,
        })))}
      `;
    }
    return notes[0].id;
  });

  const notes = await getSessionNotes(sessionId);
  const createdNote = notes.find(note => note.id === noteId);
  if (!createdNote) throw new NotFoundError('Session note not found after creation');
  return createdNote;
}

/**
 * Replaces a note and its eligible youth links atomically.
 * @param sessionId - Accessible session owning the note.
 * @param noteId - Existing note; a missing target is a not-found error.
 * @param data - Validated replacement content and youth IDs.
 * @param user - User checked for access and recorded as updater.
 * @example updateSessionNote(sessionId, noteId, data, user) // complete saved note
 */
export async function updateSessionNote(
  sessionId: string,
  noteId: string,
  data: UpdateSessionNoteInput,
  user: AccessTokenPayload,
) {
  await transaction(user.userId, 'updateSessionNote', async trx => {
    const notes = await trx<{ id: string; enrollmentRequired: boolean }[]>`
      SELECT sn.id, p.enrollment_required
      FROM session_notes sn
      INNER JOIN program_sessions cs ON cs.id = sn.session_id
      INNER JOIN programs p ON p.id = cs.program_id
      WHERE sn.id = ${noteId}
        AND sn.session_id = ${sessionId}
      FOR UPDATE OF sn
    `;
    if (!notes.length) throw new NotFoundError('Session note not found');

    await assertYouthEligibility(
      trx,
      sessionId,
      notes[0].enrollmentRequired,
      data.youthIds,
    );

    await trx`
      UPDATE session_notes
      SET category = ${data.category},
          details = ${data.details}
      WHERE id = ${noteId}
    `;
    await trx`DELETE FROM session_note_has_youth WHERE note_id = ${noteId}`;
    if (data.youthIds.length) {
      await trx`
        INSERT INTO session_note_has_youth ${trx(data.youthIds.map(youthId => ({
          noteId,
          youthId,
        })))}
      `;
    }
  });

  const notes = await getSessionNotes(sessionId);
  const updatedNote = notes.find(note => note.id === noteId);
  if (!updatedNote) throw new NotFoundError('Session note not found after update');
  return updatedNote;
}

/**
 * Deletes a note belonging to an accessible session.
 * @param sessionId - Session whose access is checked.
 * @param noteId - Note to remove; missing targets are not-found errors.
 * @param userId - User recorded on the deletion.
 * @example deleteSessionNote(sessionId, noteId, userId) // removes the note
 */
export async function deleteSessionNote(
  sessionId: string,
  noteId: string,
  userId: string,
) {
  const deleted = await transaction(userId, 'deleteSessionNote', trx => trx`
    DELETE FROM session_notes
    WHERE id = ${noteId}
      AND session_id = ${sessionId}
    RETURNING id
  `);
  if (!deleted.length) throw new NotFoundError('Session note not found');
}

/**
 * Removes one youth link without deleting the session note.
 * @param sessionId - Accessible session owning the note.
 * @param noteId - Note whose link changes.
 * @param youthId - Linked youth; missing links are not-found errors.
 * @param userId - User recorded on the change.
 * @example unlinkYouthFromSessionNote(sessionId, noteId, youthId, userId) // preserves other links
 */
export async function unlinkYouthFromSessionNote(
  sessionId: string,
  noteId: string,
  youthId: string,
  userId: string,
) {
  const unlinked = await transaction(userId, 'unlinkYouthFromSessionNote', trx => trx`
    DELETE FROM session_note_has_youth sny
    USING session_notes sn
    WHERE sny.note_id = sn.id
      AND sn.id = ${noteId}
      AND sn.session_id = ${sessionId}
      AND sny.youth_id = ${youthId}
    RETURNING sny.note_id
  `);
  if (!unlinked.length) throw new NotFoundError('Session note youth link not found');
}

/**
 * Rejects links to youth outside the session roster or open-session attendance.
 * @param trx - Caller-owned transaction used for eligibility reads.
 * @param sessionId - Session receiving the youth links.
 * @param enrollmentRequired - Whether enrollment determines eligibility.
 * @param youthIds - Validated distinct IDs; an empty list requires no checks.
 * @example assertYouthEligibility(trx, sessionId, true, []) // accepts a note without youth links
 */
async function assertYouthEligibility(
  trx: typeof sql,
  sessionId: string,
  enrollmentRequired: boolean,
  youthIds: string[],
) {
  if (!youthIds.length) return;
  const eligibleYouth = !enrollmentRequired
    ? await trx<{ youthId: string }[]>`
        SELECT ar.youth_id
        FROM attendance_records ar
        WHERE ar.session_id = ${sessionId}
          AND ar.status = 'present'
          AND ar.youth_id = ANY(${sql.array(youthIds)}::uuid[])
      `
    : await trx<{ youthId: string }[]>`
        SELECT ce.youth_id
        FROM program_sessions cs
        INNER JOIN program_enrollments ce ON ce.program_id = cs.program_id AND ce.cycle_id = cs.cycle_id
        WHERE cs.id = ${sessionId}
          AND ce.youth_id = ANY(${sql.array(youthIds)}::uuid[])
          AND ce.enrolled_on <= cs.date
          AND (
            ce.withdrawn_on IS NULL
            OR ce.withdrawn_on > cs.date
          )
      `;
  if (eligibleYouth.length !== youthIds.length) {
    throw new ConflictError(
      'Session notes can only reference youth in the session roster',
    );
  }
}
