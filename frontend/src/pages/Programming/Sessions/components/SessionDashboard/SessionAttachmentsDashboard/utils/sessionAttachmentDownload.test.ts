// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { getSessionAttachmentDownloadName } from './sessionAttachmentDownload';

describe('sessionAttachmentDownload', () => {
  it('builds safe attachment downloads from the title and MIME type', () => {
    expect(getSessionAttachmentDownloadName({
      title: 'Workshop / Photos.',
      mimeType: 'image/png',
    })).toBe('Workshop - Photos.png');
  });
});
