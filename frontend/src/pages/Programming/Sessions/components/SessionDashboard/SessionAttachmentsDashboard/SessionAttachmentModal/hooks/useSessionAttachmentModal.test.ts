import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../../types';
import { makeProgramSession } from '../../../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../../../tests/queryClientTestUtils';
import useSessionAttachmentModal from './useSessionAttachmentModal';

vi.mock('../../../../../api/sessions.api', () => ({
  getSessionRoster: vi.fn().mockResolvedValue([]),
}));

describe('useSessionAttachmentModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('normalizes upload metadata, selected youth, and the file command', async () => {
    const onSave = vi.fn<Parameters<typeof useSessionAttachmentModal>[0]['onSave']>().mockResolvedValue(undefined);
    const wrapper = createQueryClientWrapper(createTestQueryClient());
    const session = makeProgramSession();
    const { result } = renderHook(() => useSessionAttachmentModal({
      queryKey: ['sessions'], session, attachment: null, onSave,
    }), { wrapper });
    const file = new File(['photo'], 'workshop.png', { type: 'image/png' });
    act(() => {
      result.current.setValue('title', ' Workshop photo ');
      result.current.setValue('file', Object.assign([file], { item: (index: number) => index === 0 ? file : null }));
      result.current.toggleYouth('youth-1');
    });

    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Workshop photo',
      description: null,
      youthIds: ['youth-1'],
      file,
    });
  });

  it('initializes an edit target and sends metadata without a file', async () => {
    const session = makeProgramSession();
    const attachment = {
      id: 'attachment-1',
      sessionId: session.id,
      title: 'Original',
      description: null,
      youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
    } as SessionAttachment;
    const onSave = vi.fn<Parameters<typeof useSessionAttachmentModal>[0]['onSave']>().mockResolvedValue(undefined);
    const wrapper = createQueryClientWrapper(createTestQueryClient());
    const { result } = renderHook(() => useSessionAttachmentModal({
      queryKey: ['sessions'], session, attachment, onSave,
    }), { wrapper });
    expect(result.current.selectedYouthIds).toEqual(['youth-1']);
    act(() => result.current.setValue('title', ' Workshop photo '));

    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Workshop photo',
      description: null,
      youthIds: ['youth-1'],
    });
  });

  it('reports upload failures and permits retry', async () => {
    const onSave = vi.fn<Parameters<typeof useSessionAttachmentModal>[0]['onSave']>()
      .mockRejectedValueOnce(new Error('Upload failed'))
      .mockResolvedValueOnce(undefined);
    const wrapper = createQueryClientWrapper(createTestQueryClient());
    const session = makeProgramSession();
    const { result } = renderHook(() => useSessionAttachmentModal({
      queryKey: ['sessions'], session, attachment: null, onSave,
    }), { wrapper });
    const file = new File(['photo'], 'workshop.png');
    act(() => result.current.setValue('file', Object.assign([file], { item: (index: number) => index === 0 ? file : null })));

    await act(() => result.current.submit());
    expect(result.current).toMatchObject({ submitStatus: 'error', statusMessages: { error: 'Upload failed' } });

    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });
});
