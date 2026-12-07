import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { YouthProfileNote } from '../../../types';
import useProfileNoteModal from './useProfileNoteModal';

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'health',
  details: 'Allergy plan: carry medication.',
  createdAt: '2026-08-19T12:00:00.000Z',
  updatedAt: '2026-08-19T12:00:00.000Z',
  createdByName: 'Admin User',
};

describe('useProfileNoteModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('initializes from the saved note and submits normalized values', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProfileNoteModal({ note, onSave }));

    expect(result.current.draft).toEqual({
      category: 'health',
      details: 'Allergy plan: carry medication.',
    });
    act(() => {
      result.current.setValue('details', '  Updated details.  ');
    });
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({ category: 'health', details: 'Updated details.' });
    expect(result.current.submitStatus).toBe('success');
  });

  it('rejects a blank note before saving', async () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useProfileNoteModal({ onSave }));

    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Enter a note.');
  });

  it('reports a save failure and allows a retry', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Save failed')).mockResolvedValue(undefined);
    const { result } = renderHook(() => useProfileNoteModal({ onSave }));
    act(() => { result.current.setValue('details', 'Retry this note'); result.current.selectCategory('general'); });

    await act(async () => result.current.submit());

    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Save failed');

    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith({ category: 'general', details: 'Retry this note' });
    expect(result.current.submitStatus).toBe('success');
  });
});
