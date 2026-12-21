import ViewFileModal from '../../../../../../../common/features/ViewFileModal/ViewFileModal';
import { getErrorMessage } from '../../../../../../../http/errors';
import { getSessionAttachmentFile } from '../api/sessionAttachments.api';
import { downloadSessionAttachment } from '../utils/sessionAttachmentDownload';
import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';

/** Supplies the preview and download requests for the opened attachment. */
export default function SessionAttachmentViewerModal({ attachment }: { attachment: SessionAttachment }) {
  const { sessionId, id } = attachment;
  return <ViewFileModal
    title={attachment.title}
    mimeType={attachment.mimeType}
    loadFile={signal => getSessionAttachmentFile(sessionId, id, { signal })}
    formatLoadError={cause => getErrorMessage(cause, 'Could not load attachment preview')}
    onDownload={() => downloadSessionAttachment(sessionId, attachment)}
  />;
}
