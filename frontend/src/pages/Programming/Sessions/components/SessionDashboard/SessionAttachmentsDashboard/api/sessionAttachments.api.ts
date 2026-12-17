import type { SetSessionAttachmentInput } from '../../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { SessionAttachment } from '../../../../types';

type CreateSessionAttachmentInput = SetSessionAttachmentInput & { file: File };

export type SaveSessionAttachmentInput = CreateSessionAttachmentInput | SetSessionAttachmentInput;

/**
 * Loads attachments linked to a saved session.
 * @param sessionId - Session whose attachments are requested.
 * @param opts - Request cancellation options.
 * @example getSessionAttachments('session-1', { signal })
 */
export function getSessionAttachments(sessionId: string, opts?: RequestOptions): Promise<SessionAttachment[]> {
  return apiClient.get<SessionAttachment[]>(`/sessions/${sessionId}/attachments`, opts);
}

/**
 * Uploads a new session attachment with multipart metadata and file content.
 * @param sessionId - Session receiving the attachment.
 * @param data - Title, optional description, linked youth IDs, and file blob.
 * @example createSessionAttachment('session-1', { title, description, youthIds, file })
 */
export function createSessionAttachment(
  sessionId: string,
  data: CreateSessionAttachmentInput,
): Promise<SessionAttachment> {
  const form = new FormData();
  form.set('title', data.title);
  if (data.description) form.set('description', data.description);
  form.set('youthIds', JSON.stringify(data.youthIds));
  form.set('file', data.file);
  return apiClient.post<SessionAttachment>(`/sessions/${sessionId}/attachments`, form);
}

/**
 * Updates metadata and youth links for an existing session attachment.
 * @param sessionId - Session owning the attachment.
 * @param attachmentId - Saved attachment ID to update.
 * @param data - Replacement title, description, and linked youth IDs.
 * @example setSessionAttachment('session-1', 'attachment-1', data)
 */
export function setSessionAttachment(
  sessionId: string,
  attachmentId: string,
  data: SetSessionAttachmentInput,
): Promise<SessionAttachment> {
  return apiClient.put<SessionAttachment>(
    `/sessions/${sessionId}/attachments/${attachmentId}`,
    data,
  );
}

/**
 * Deletes a saved session attachment.
 * @param sessionId - Session owning the attachment.
 * @param attachmentId - Saved attachment ID to delete.
 * @example deleteSessionAttachment('session-1', 'attachment-1')
 */
export function deleteSessionAttachment(sessionId: string, attachmentId: string): Promise<void> {
  return apiClient.delete<void>(`/sessions/${sessionId}/attachments/${attachmentId}`);
}

/**
 * Downloads the binary file payload for a saved session attachment.
 * @param sessionId - Session owning the attachment.
 * @param attachmentId - Saved attachment ID to retrieve.
 * @param opts - Request cancellation options.
 * @example getSessionAttachmentFile('session-1', 'attachment-1', { signal })
 */
export function getSessionAttachmentFile(
  sessionId: string,
  attachmentId: string,
  opts?: RequestOptions,
): Promise<Blob> {
  return apiClient.download(
    `/sessions/${sessionId}/attachments/${attachmentId}/file`,
    opts,
  );
}
