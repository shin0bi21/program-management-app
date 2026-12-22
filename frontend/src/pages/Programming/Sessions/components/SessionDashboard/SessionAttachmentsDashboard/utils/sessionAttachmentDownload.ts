import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import { getSessionAttachmentFile } from '../api/sessionAttachments.api';

const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

/**
 * Builds a filesystem-safe download filename from an attachment's title and MIME type.
 * @param attachment - Attachment metadata supplying display title and MIME type.
 * @example getSessionAttachmentDownloadName({ title: 'Workshop / Photos.', mimeType: 'image/png' }) // 'Workshop - Photos.png'
 */
function getSessionAttachmentDownloadName(
  attachment: Pick<SessionAttachment, 'title' | 'mimeType'>,
) {
  const safeBase = attachment.title
    .split('')
    .map(character => character.charCodeAt(0) < 32 ? '-' : character)
    .join('')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim() || 'attachment';

  return `${safeBase}${ATTACHMENT_EXTENSIONS[attachment.mimeType] ?? ''}`;
}

/**
 * Fetches an attachment blob and triggers a browser file download.
 * @param sessionId - Session owning the attachment.
 * @param attachment - Saved attachment metadata used for the download filename.
 * @example await downloadSessionAttachment(session.id, attachment)
 */
export async function downloadSessionAttachment(
  sessionId: string,
  attachment: SessionAttachment,
) {
  const blob = await getSessionAttachmentFile(sessionId, attachment.id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = getSessionAttachmentDownloadName(attachment);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
