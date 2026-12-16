import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { LeadNote } from '../../../types';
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
  it('submits a normalized note through its owner', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useLeadNoteModal({ note: { ...note, details: `  ${note.details}  ` }, onSave }));

    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith(note.details);
  });
});
