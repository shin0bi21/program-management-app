import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import { makeProgramSession } from '../../../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../../../tests/queryClientTestUtils';
import useSessionAttachmentModal from './useSessionAttachmentModal';

vi.mock('../../../../../api/sessions.api', () => ({
  getSessionRoster: vi.fn().mockResolvedValue([]),
}));

const session = makeProgramSession();
const attachment = {
  id: 'attachment-1',
  sessionId: session.id,
  title: 'Workshop photo',
  description: null,
  youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
} as SessionAttachment;

describe('useSessionAttachmentModal', () => {
  it('initializes an edit target and saves cleared youth links', async () => {
    const onSave = vi.fn<Parameters<ReturnType<typeof useSessionAttachmentModal>['handleSubmit']>[0]>();
    const wrapper = createQueryClientWrapper(createTestQueryClient());
    const { result } = renderHook(() => useSessionAttachmentModal({
      queryKey: ['sessions'], session, attachment,
    }), { wrapper });
    expect(result.current.draft.youthIds).toEqual(['youth-1']);

    await act(() => result.current.selectYouthIds([]));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      title: 'Workshop photo',
      description: null,
      youthIds: [],
    }));
  });
});
