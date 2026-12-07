import { sql } from '../../../../common/db/client.ts';
import { InternalServerError, NotFoundError } from '../../../../common/errors.ts';
import type { SetYouthProfileNoteInput } from '../../youthProfileNote.schemas.ts';
import { createRowAudit, updateRowAudit } from '../../../../common/services/auditRow.ts';

export async function getYouthProfileNotes(youthId: string) {
  await assertYouthExists(youthId);
  return sql`
    SELECT note.id, note.youth_id, note.category, note.details,
      note.created_at, note.updated_at,
      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by_name
    FROM youth_profile_notes note
    LEFT JOIN users author ON author.id = note.created_by
    WHERE note.youth_id = ${youthId}
    ORDER BY note.created_at DESC
  `;
}
export function setYouthProfileNote(youthId: string, data: SetYouthProfileNoteInput, userId: string, noteId?: string) {
  return noteId
    ? updateYouthProfileNoteRecord(youthId, noteId, data, userId)
    : insertYouthProfileNote(youthId, data, userId);
}

export async function deleteYouthProfileNote(youthId: string, noteId: string) {
  const rows = await sql`DELETE FROM youth_profile_notes WHERE id = ${noteId} AND youth_id = ${youthId} RETURNING id`;
  if (!rows.length) throw new NotFoundError('Profile note not found');
}

async function insertYouthProfileNote(youthId: string, data: SetYouthProfileNoteInput, userId: string) {
  await assertYouthExists(youthId);
  const rows = await sql`
    INSERT INTO youth_profile_notes ${sql({
      youthId,
      category: data.category,
      details: data.details,
      ...createRowAudit(userId),
    })}
    RETURNING id
  `;
  if (!rows[0]) throw new InternalServerError('Profile note creation returned no record');
  const note = (await getYouthProfileNotes(youthId)).find(note => note.id === rows[0].id);
  if (!note) throw new NotFoundError('Profile note not found');
  return note;
}
async function updateYouthProfileNoteRecord(youthId: string, noteId: string, data: SetYouthProfileNoteInput, userId: string) {
  const rows = await sql`
    UPDATE youth_profile_notes SET category = ${data.category}, details = ${data.details},
      ${updateRowAudit(sql, userId)}
    WHERE id = ${noteId} AND youth_id = ${youthId} RETURNING id
  `;
  if (!rows.length) throw new NotFoundError('Profile note not found');
  const note = (await getYouthProfileNotes(youthId)).find(note => note.id === noteId);
  if (!note) throw new NotFoundError('Profile note not found');
  return note;
}

async function assertYouthExists(youthId: string) {
  const rows = await sql`SELECT 1 FROM youth_profiles WHERE user_id = ${youthId} LIMIT 1`;
  if (!rows.length) throw new NotFoundError('Youth profile not found');
}
