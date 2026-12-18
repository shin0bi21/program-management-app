import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { LeadNote } from '../../../../../../../backend/src/features/outreach/leads/contracts/leadNote.schemas';
import useLeadNoteModal from './useLeadNoteModal';

const note: LeadNote = {
  id: 'note-1',
  leadId: 'lead-1',
  category: 'follow_up',
  details: 'Called and left a message.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

describe('useLeadNoteModal', () => {
  it('submits the note through its owner', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useLeadNoteModal({ note, onSave }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(note.details));
  });
});
