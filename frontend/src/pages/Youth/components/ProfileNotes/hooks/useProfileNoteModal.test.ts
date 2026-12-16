import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { YouthProfileNote } from '../../../types';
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
  it('initializes from the saved note and submits the chosen category with normalized details', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProfileNoteModal({ note: { ...note, details: `  ${note.details}  ` }, onSave }));

    expect(result.current.draft).toEqual({
      category: 'health',
      details: '  Allergy plan: carry medication.  ',
    });
    await act(() => result.current.selectCategory('general'));
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({ category: 'general', details: 'Allergy plan: carry medication.' });
  });
});
