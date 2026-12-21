import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getLeadNotes } from '../api/leadNotes.api';
import type { LeadNote } from '../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';
import useLeadNotes from './useLeadNotes';

vi.mock('../api/leadNotes.api', () => ({
  getLeadNotes: vi.fn(),
  setLeadNote: vi.fn(),
  deleteLeadNote: vi.fn(),
}));

const LEADS_QUERY_KEY = ['leads'] as const;
const note: LeadNote = {
  id: 'note-1', leadId: 'lead-1', category: 'follow_up', details: 'Called guardian.',
  createdAt: '2026-08-07T13:00:00.000Z',
  createdBy: 'Quinton Macnevin',
};

describe('useLeadNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLeadNotes).mockResolvedValue([note]);
  });

  it('loads notes for the selected lead and requests the new selection when it changes', async () => {
    const { result, rerender } = renderHook(
      ({ leadId }) => useLeadNotes(leadId, LEADS_QUERY_KEY),
      { initialProps: { leadId: note.leadId }, wrapper: createQueryClientWrapper(createTestQueryClient()) },
    );

    await waitFor(() => expect(result.current.notes).toEqual([note]));

    vi.mocked(getLeadNotes).mockResolvedValue([]);
    rerender({ leadId: 'lead-2' });

    await waitFor(() => expect(getLeadNotes).toHaveBeenLastCalledWith(
      'lead-2',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ));
  });
});
