import crypto from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import path from 'path';
import { sql } from '../../../../../common/db/client.ts';
import { BadRequestError, NotFoundError } from '../../../../../common/errors.ts';
import { deleteData, saveData } from '../../../../../common/services/dataService.ts';
import { assertSessionRosterYouth } from '../shared/sessionYouthEligibility.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type {
  CreateSessionAttachmentInput,
  SetSessionAttachmentInput,
} from '../../../../../contracts/programming/sessions/session.schemas.ts';
import {
  finalizeQuarantinedUpload,
  quarantineUpload,
  restoreQuarantinedUpload,
  type QuarantinedUpload,
  type UploadedFile,
} from '../../../../../common/services/uploadFileService.ts';

const uploadRoot = path.resolve(process.env.UPLOAD_ROOT ?? path.join(process.cwd(), 'uploads'));
const attachmentRoot = path.join(uploadRoot, 'sessions');
const supportedTypes = new Map([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['text/plain', '.txt'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
]);

/** Attachment metadata shared by list, upload, and metadata-update responses. */
export interface SessionAttachmentRow {
  id: string;
  sessionId: string;
  title: string;
  description: string | null;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  createdAt: Date;
  createdBy: string | null;
  youth: { youthId: string; firstName: string; lastName: string }[];
}

/**
 * Lists attachments and linked youth for an accessible session.
 * File sizes are numeric bytes; the upload boundary limits files to 15 MB,
 * safely within PostgreSQL integer range.
 * @param sessionId - Session whose attachment metadata is requested.
 * @example getSessionAttachments(sessionId) // newest attachments first
 */
export async function getSessionAttachments(sessionId: string) {
  return sql<SessionAttachmentRow[]>`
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
function getSessionAttachmentRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<SessionAttachmentRow[]>`
    SELECT
      sa.id,
      sa.session_id,
      sa.title,
      sa.description,
      sa.original_filename,
      sa.mime_type,
      sa.file_size::integer AS file_size,
      sa.created_at,

      CONCAT_WS(' ', author.first_name, author.last_name) AS created_by,
      COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
        'youthId', youth.id, 'firstName', youth.first_name, 'lastName', youth.last_name
      ) ORDER BY youth.first_name, youth.last_name)
        FILTER (WHERE youth.id IS NOT NULL), '[]'::json) AS youth
    FROM session_attachments sa
    LEFT JOIN users author ON author.id = sa.created_by
    LEFT JOIN session_attachment_has_youth sahy ON sahy.attachment_id = sa.id
    LEFT JOIN users youth ON youth.id = sahy.youth_id
    WHERE ${appliedFilters}
    GROUP BY sa.id, author.id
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
  const rows = await sql<{ storageKey: string; title: string; mimeType: string }[]>`
    SELECT storage_key, title, mime_type
    FROM session_attachments
    WHERE id = ${attachmentId} AND session_id = ${sessionId}
  `;
  if (!rows.length) throw new NotFoundError('Session attachment not found');
  return {
    path: path.join(attachmentRoot, rows[0].storageKey),
    filename: `${safeDownloadTitle(rows[0].title)}${supportedTypes.get(rows[0].mimeType) ?? ''}`,
    mimeType: rows[0].mimeType,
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
  const storageKey = `${crypto.randomUUID()}${extension}`;
  const filePath = path.join(attachmentRoot, storageKey);
  await mkdir(attachmentRoot, { recursive: true });
  await writeFile(filePath, file.buffer, { flag: 'wx' });

  // 2. Save metadata and youth links, removing the stored file if the save fails.
  try {
    return await saveData({
      table: 'session_attachments',
      userId: user.userId,
      id: undefined,
      notFound: 'Session attachment not found',
      read: (trx, attachmentId) => getSessionAttachmentRows(trx`sa.id = ${attachmentId}`, trx),
      write: async trx => {
        await assertSessionRosterYouth(
          trx,
          sessionId,
          data.youthIds,
          'Session attachments can only reference youth in the session roster',
          { lockSession: true },
        );
        const written = await trx<{ id: string }[]>`
          INSERT INTO session_attachments ${trx({
            sessionId,
            title: data.title,
            description: data.description,
            storageKey,
            originalFilename: file.filename,
            mimeType: file.mimetype,
            fileSize: file.size,
          })}
          RETURNING id
        `;
        if (data.youthIds.length) {
          await trx`
            INSERT INTO session_attachment_has_youth ${trx(data.youthIds.map(youthId => ({
              attachmentId: written[0].id,
              youthId,
            })))}
          `;
        }
        return written;
      },
    });
  } catch (error) {
    await unlink(filePath).catch(() => {});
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
  return saveData({
    table: 'session_attachments',
    userId: user.userId,
    id: attachmentId,
    notFound: 'Session attachment not found',
    read: (trx, id) => getSessionAttachmentRows(trx`sa.id = ${id} AND sa.session_id = ${sessionId}`, trx),
    write: async trx => {
      await assertSessionRosterYouth(
        trx,
        sessionId,
        data.youthIds,
        'Session attachments can only reference youth in the session roster',
      );
      const written = await trx<{ id: string }[]>`
        UPDATE session_attachments
        SET title = ${data.title},
            description = ${data.description}
        WHERE id = ${attachmentId}
        RETURNING id
      `;
      await trx`DELETE FROM session_attachment_has_youth WHERE attachment_id = ${attachmentId}`;
      if (data.youthIds.length) {
        await trx`
          INSERT INTO session_attachment_has_youth ${trx(data.youthIds.map(youthId => ({
            attachmentId,
            youthId,
          })))}
        `;
      }
      return written;
    },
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
    await deleteData({
      table: 'session_attachments',
      userId: user.userId,
      id: attachmentId,
      notFound: 'Session attachment not found',
      read: (trx, id) => trx<{ id: string; storageKey: string }[]>`
        SELECT id, storage_key
        FROM session_attachments
        WHERE id = ${id} AND session_id = ${sessionId}
      `,
      write: async (trx, previous) => {
        quarantined = await quarantineUpload(path.join(attachmentRoot, previous.storageKey));
        await trx`DELETE FROM session_attachments WHERE id = ${previous.id}`;
      },
    });
  } catch (error) {
    await restoreQuarantinedUpload(quarantined);
    throw error;
  }

  // 2. Remove the file once the deletion has committed.
  await finalizeQuarantinedUpload(quarantined);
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
