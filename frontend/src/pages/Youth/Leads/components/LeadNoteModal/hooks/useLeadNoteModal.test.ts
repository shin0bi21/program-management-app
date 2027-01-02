import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { LeadNote, SetLeadNoteInput } from '../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';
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
  it('initializes the form with the saved note text', async () => {
    const onSubmit = vi.fn<(input: SetLeadNoteInput) => void>();
    const { result } = renderHook(() => useLeadNoteModal({ note }));

    await act(() => result.current.handleSubmit(input => onSubmit(input))());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ details: note.details });
  });
});
