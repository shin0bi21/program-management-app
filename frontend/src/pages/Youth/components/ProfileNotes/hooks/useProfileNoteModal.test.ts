import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import useProfileNoteModal from './useProfileNoteModal';

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'health',
  details: 'Allergy plan: carry medication.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

describe('useProfileNoteModal', () => {
  it('initializes from the saved note and submits the chosen category', async () => {
    const onSave = vi.fn<Parameters<typeof useProfileNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProfileNoteModal({ note, onSave }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    expect(result.current.draft).toEqual({
      category: 'health',
      details: 'Allergy plan: carry medication.',
    });
    await act(() => result.current.selectCategory('general'));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ category: 'general', details: 'Allergy plan: carry medication.' }));
  });
});
