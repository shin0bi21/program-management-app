import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../../tests/queryClientTestUtils';
import type { YouthProfileNote } from '../../../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import useProfileNoteModal from './useProfileNoteModal';

vi.mock('../../../../api/youth.api', () => ({
  getYouthProfileNoteReferenceData: vi.fn().mockResolvedValue({
    categories: [
      { id: 'general', name: 'General' },
      { id: 'health', name: 'Health' },
      { id: 'preference', name: 'Preference' },
    ],
  }),
}));

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'health',
  categoryLabel: 'Health',
  details: 'Allergy plan: carry medication.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

describe('useProfileNoteModal', () => {
  it('initializes from the saved note and submits the chosen category', async () => {
    const onSave = vi.fn<Parameters<ReturnType<typeof useProfileNoteModal>['handleSubmit']>[0]>();
    const { result } = renderHook(() => useProfileNoteModal({ note }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    expect(result.current.draft).toEqual({
      category: 'health',
      details: 'Allergy plan: carry medication.',
    });
    await act(() => result.current.selectCategory('general'));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave.mock.lastCall?.[0]).toEqual({ category: 'general', details: 'Allergy plan: carry medication.' }));
  });
});
