import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createLeadNote } from '../../../api/leads.api';
import type { Lead, LeadNote } from '../../../types';
import useLeadNoteModal from './useLeadNoteModal';

vi.mock('../../../api/leads.api', () => ({ createLeadNote: vi.fn() }));

const lead = {
  id: 'lead-1',
  status: 'new',
  youthFirstName: 'Avery',
  youthLastName: 'Outreach',
} as Lead;
const note: LeadNote = {
  id: 'note-1',
  leadId: lead.id,
  category: 'follow_up',
  details: 'Called and left a message.',
  createdAt: '2026-08-07T13:00:00.000Z',
  updatedAt: '2026-08-07T13:00:00.000Z',
  createdByName: 'Quinton Macnevin',
};

describe('useLeadNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createLeadNote).mockResolvedValue(note);
  });

  it('creates a normalized note and reports success', async () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() => useLeadNoteModal({
      lead,
      onSaved,
    }));

    act(() => result.current.setValue('details', '  Called and left a message.  '));
    await act(() => result.current.submit());

    expect(createLeadNote).toHaveBeenCalledWith(lead.id, note.details);
    expect(onSaved).toHaveBeenCalledWith(note);
    expect(result.current.submitStatus).toBe('success');
    expect(result.current.statusMessage).toBe('Follow-up note added.');
  });

  it('rejects a whitespace-only direct submission', async () => {
    const { result } = renderHook(() => useLeadNoteModal({
      lead,
      onSaved: vi.fn(),
    }));

    act(() => result.current.setValue('details', '   '));
    await act(() => result.current.submit());

    expect(createLeadNote).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessage).toBe('Enter a follow-up note.');
  });

  it('preserves the draft when equivalent target objects are recreated', async () => {
    const onSaved = vi.fn();
    const view = renderHook(
      ({ currentLead }) => useLeadNoteModal({
        lead: currentLead,
        onSaved,
      }),
      { initialProps: { currentLead: lead } },
    );

    act(() => view.result.current.setValue('details', 'Draft in progress'));
    view.rerender({ currentLead: { ...lead } });

    await act(() => view.result.current.submit());

    expect(createLeadNote).toHaveBeenCalledWith(lead.id, 'Draft in progress');
  });

  it('shows a save failure and permits a retry', async () => {
    vi.mocked(createLeadNote)
      .mockRejectedValueOnce(new Error('Could not save note'))
      .mockResolvedValueOnce(note);
    const onSaved = vi.fn();
    const { result } = renderHook(() => useLeadNoteModal({
      lead,
      onSaved,
    }));
    act(() => result.current.setValue('details', note.details));

    await act(() => result.current.submit());
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessage).toBe('Could not save note');
    expect(onSaved).not.toHaveBeenCalled();

    await act(() => result.current.submit());
    expect(createLeadNote).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalledWith(note);
    expect(result.current.submitStatus).toBe('success');
  });
});
