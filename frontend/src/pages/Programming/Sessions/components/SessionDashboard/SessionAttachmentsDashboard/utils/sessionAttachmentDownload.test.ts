import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import { getSessionAttachmentFile } from '../api/sessionAttachments.api';
import { downloadSessionAttachment } from './sessionAttachmentDownload';

vi.mock('../api/sessionAttachments.api', () => ({ getSessionAttachmentFile: vi.fn() }));

const attachment: SessionAttachment = {
  id: 'attachment-1',
  sessionId: 'session-1',
  title: 'Workshop / Photos.',
  description: null,
  originalFilename: 'photos.png',
  mimeType: 'image/png',
  fileSize: 5,
  createdAt: '2026-11-10T15:00:00.000Z',
  createdBy: 'Jordan Lee',
  youth: [],
};

describe('downloadSessionAttachment', () => {
  afterEach(() => vi.restoreAllMocks());

  it('downloads the attachment under a filesystem-safe name built from its title and MIME type', async () => {
    const blob = new Blob(['photo']);
    vi.mocked(getSessionAttachmentFile).mockResolvedValue(blob);
    URL.createObjectURL = vi.fn(() => 'blob:attachment');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this).toMatchObject({ href: 'blob:attachment', download: 'Workshop - Photos.png' });
    });

    await downloadSessionAttachment('session-1', attachment);

    expect(getSessionAttachmentFile).toHaveBeenCalledExactlyOnceWith('session-1', 'attachment-1');
    expect(click).toHaveBeenCalledOnce();
  });
});
