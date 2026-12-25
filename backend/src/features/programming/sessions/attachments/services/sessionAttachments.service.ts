import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { BadRequestError, NotFoundError } from '../../../../../common/errors.ts';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import {
  createStorageKey,
  deleteFileRecord,
  finalizeQuarantinedUpload,
  IMAGE_MIME_TYPES,
  insertFileRecord,
  quarantineUpload,
  removeUploadFiles,
  resolveUploadPath,
  restoreQuarantinedUpload,
  writeUploadFile,
  type QuarantinedUpload,
  type UploadedFile,
} from '../../../../../common/services/uploadFileService.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { assertSessionRosterYouth, syncSessionYouthLinks } from '../../common/services/session.service.ts';
import type {
  CreateSessionAttachmentInput,
  SessionAttachment,
  SetSessionAttachmentInput,
} from '../contracts/sessionAttachments.schemas.ts';

const ATTACHMENT_TABLE = 'session_attachments';
const ATTACHMENT_NOT_FOUND = 'Session attachment not found';

const supportedTypes = new Map([
  ...IMAGE_MIME_TYPES,
  ['application/pdf', '.pdf'],
  ['text/plain', '.txt'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
]);

/**
 * Lists attachments and linked youth for an accessible session.
 * File sizes are numeric bytes; the upload boundary limits files to 15 MB,
 * safely within PostgreSQL integer range.
 * @param sessionId - Session whose attachment metadata is requested.
 * @example getSessionAttachments(sessionId) // newest attachments first
 */
export async function getSessionAttachments(sessionId: string) {
  return sql<SessionAttachment[]>`
    ${getSessionAttachmentRows(sql`sa.session_id = ${sessionId}`)}
    ORDER BY sa.created_at DESC
  `;
}

/**
 * Builds attachment rows with linked youth in the scope supplied by the caller.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getSessionAttachmentRows(trx`sa.id = ${attachmentId}`, trx)
 */
function getSessionAttachmentRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<SessionAttachment[]>`
    SELECT
      sa.id,
      sa.session_id,
      sa.title,
      sa.description,
      f.filename,
      f.mime_type,
      f.file_size::integer AS file_size,
      sa.created_at,

      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by,
      COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
        'youthId', youth.id, 'firstName', youth.first_name, 'lastName', youth.last_name
      ) ORDER BY youth.first_name, youth.last_name)
        FILTER (WHERE youth.id IS NOT NULL), '[]'::json) AS youth
    FROM session_attachments sa
    INNER JOIN files f ON f.id = sa.file_id
    LEFT JOIN users author ON author.id = sa.created_by
    LEFT JOIN session_attachment_has_youth sahy ON sahy.attachment_id = sa.id
    LEFT JOIN users youth ON youth.id = sahy.youth_id
    WHERE ${appliedFilters}
    GROUP BY sa.id, f.id, author.id
  `;
}

/**
 * Resolves an accessible attachment's file path and sanitized download name.
 * @param sessionId - Accessible session owning the attachment.
 * @param attachmentId - Existing attachment; missing targets are not-found errors.
 * @example getSessionAttachmentFile(sessionId, attachmentId) // path and download metadata
 */
export async function getSessionAttachmentFile(
  sessionId: string,
  attachmentId: string,
) {
  const [attachment] = await sql<{ storageKey: string; title: string; mimeType: string }[]>`
    SELECT f.storage_key, sa.title, f.mime_type
    FROM session_attachments sa
    INNER JOIN files f ON f.id = sa.file_id
    WHERE sa.id = ${attachmentId} AND sa.session_id = ${sessionId}
  `;
  if (!attachment) throw new NotFoundError('Session attachment not found');
  return {
    path: resolveUploadPath(attachment.storageKey),
    filename: `${safeDownloadTitle(attachment.title)}${supportedTypes.get(attachment.mimeType) ?? ''}`,
    mimeType: attachment.mimeType,
  };
}

/**
 * Stores an upload and atomically creates its metadata and eligible youth links.
 * Removes the stored file if the database write fails.
 * @param sessionId - Accessible session receiving the attachment.
 * @param data - Validated title, description, and distinct roster youth IDs.
 * @param file - Required upload supplied by the shared 15 MB upload middleware.
 * @param user - User checked for access and recorded as author.
 * @example createSessionAttachment(sessionId, data, file, user) // saved metadata with a numeric fileSize
 */
export async function createSessionAttachment(
  sessionId: string,
  data: CreateSessionAttachmentInput,
  file: UploadedFile | undefined,
  user: AccessTokenPayload,
) {
  if (!file) throw new BadRequestError('An attachment file is required');
  const extension = supportedTypes.get(file.mimetype);
  if (!extension) throw new BadRequestError('Unsupported attachment file type');

  // 1. Store the validated file before saving its metadata.
  const storageKey = createStorageKey('sessions', extension);
  await writeUploadFile(storageKey, file.buffer);

  // 2. Save metadata and youth links, removing the stored file if the save fails.
  try {
    return await transaction(user.userId, async trx => {
      await assertSessionRosterYouth(
        trx,
        sessionId,
        data.youthIds,
        'Session attachments can only reference youth in the session roster',
        { lockSession: true },
      );

      const fileId = await insertFileRecord(trx, {
        storageKey,
        filename: file.filename,
        mimeType: file.mimetype,
        fileSize: file.size,
        createdBy: user.userId,
      });

      const row = await setRow(trx, ATTACHMENT_TABLE, {
        sessionId,
        fileId,
        title: data.title,
        description: data.description,
      });

      if (data.youthIds.length) {
        await trx`
          INSERT INTO session_attachment_has_youth ${trx(data.youthIds.map(youthId => ({
            attachmentId: row.id,
            youthId,
          })))}
        `;
      }

      return validateRow(await getSessionAttachmentRows(trx`sa.id = ${row.id}`, trx), ATTACHMENT_TABLE);
    });
  } catch (error) {
    await removeUploadFiles([storageKey]);
    throw error;
  }
}

/**
 * Replaces attachment metadata and eligible youth links without changing the file.
 * @param sessionId - Accessible session owning the attachment.
 * @param attachmentId - Existing attachment; missing targets are not-found errors.
 * @param data - Validated replacement metadata and distinct roster youth IDs.
 * @param user - User checked for access and recorded as updater.
 * @example setSessionAttachment(sessionId, attachmentId, data, user) // saved metadata
 */
export async function setSessionAttachment(
  sessionId: string,
  attachmentId: string,
  data: SetSessionAttachmentInput,
  user: AccessTokenPayload,
) {
  return transaction(user.userId, async trx => {
    const previous = await lockSessionAttachment(trx, attachmentId, sessionId);

    await setRow(trx, ATTACHMENT_TABLE, {
      title: data.title,
      description: data.description,
    }, attachmentId);

    await syncSessionYouthLinks(
      trx,
      { table: 'session_attachment_has_youth', parentColumn: 'attachment_id', parentId: attachmentId },
      sessionId,
      previous.youth.map(youth => youth.youthId),
      data.youthIds,
      'Session attachments can only reference youth in the session roster',
    );

    return validateRow(
      await getSessionAttachmentRows(trx`sa.id = ${attachmentId} AND sa.session_id = ${sessionId}`, trx),
      ATTACHMENT_TABLE,
    );
  });
}

/**
 * Deletes attachment metadata and its file, putting the file back if the deletion fails.
 * @param sessionId - Accessible session owning the attachment.
 * @param attachmentId - Existing attachment; missing targets are not-found errors.
 * @param user - User requesting deletion.
 * @example deleteSessionAttachment(sessionId, attachmentId, user) // removes metadata and file
 */
export async function deleteSessionAttachment(
  sessionId: string,
  attachmentId: string,
  user: AccessTokenPayload,
) {
  // 1. Move the file aside while the record is locked, and restore it if the deletion fails.
  let quarantined: QuarantinedUpload | null = null;
  try {
    await transaction(user.userId, async trx => {
      const previous = await lockSessionAttachment(trx, attachmentId, sessionId, () => trx<{ id: string; fileId: string; storageKey: string }[]>`
        SELECT sa.id, sa.file_id, f.storage_key
        FROM session_attachments sa
        INNER JOIN files f ON f.id = sa.file_id
        WHERE sa.id = ${attachmentId} AND sa.session_id = ${sessionId}
      `);

      quarantined = await quarantineUpload(resolveUploadPath(previous.storageKey));
      await deleteRow(trx, ATTACHMENT_TABLE, previous.id);
      await deleteFileRecord(trx, previous.fileId);
    });
  } catch (error) {
    await restoreQuarantinedUpload(quarantined);
    throw error;
  }

  // 2. Remove the file once the deletion has committed.
  await finalizeQuarantinedUpload(quarantined);
}

/**
 * Locks and reads one attachment belonging to the session; missing or cross-session rows are 404.
 * @example const attachment = await lockSessionAttachment(trx, attachmentId, sessionId)
 */
function lockSessionAttachment(trx: TransactionSql, attachmentId: string, sessionId: string): Promise<SessionAttachment>;
function lockSessionAttachment<Row>(
  trx: TransactionSql,
  attachmentId: string,
  sessionId: string,
  read: () => PromiseLike<Row[]>,
): Promise<Row>;
function lockSessionAttachment<Row>(
  trx: TransactionSql,
  attachmentId: string,
  sessionId: string,
  read?: () => PromiseLike<Row[]>,
) {
  if (read) return lockRow(trx, ATTACHMENT_TABLE, attachmentId, read, ATTACHMENT_NOT_FOUND);
  return lockRow(
    trx,
    ATTACHMENT_TABLE,
    attachmentId,
    () => getSessionAttachmentRows(trx`sa.id = ${attachmentId} AND sa.session_id = ${sessionId}`, trx),
    ATTACHMENT_NOT_FOUND,
  );
}

/**
 * Removes control characters and unsafe filename punctuation from a download title.
 * @param title - Attachment title; blank or fully removed titles use 'attachment'.
 * @example safeDownloadTitle('Updated / worksheet.') // 'Updated - worksheet'
 */
function safeDownloadTitle(title: string) {
  return title
    .split('')
    .map(character => character.charCodeAt(0) < 32 ? '-' : character)
    .join('')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim() || 'attachment';
}
