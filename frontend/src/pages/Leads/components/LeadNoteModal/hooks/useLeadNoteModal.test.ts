import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useLeadNoteModal from './useLeadNoteModal';

const details = 'Called and left a message.';

describe('useLeadNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits a normalized note through its owner', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadNoteModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useLeadNoteModal({ onSave }));

    act(() => result.current.setValue('details', `  ${details}  `));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith(details);
  });

  it('rejects a whitespace-only direct submission', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadNoteModal>[0]['onSave']>();
    const { result } = renderHook(() => useLeadNoteModal({ onSave }));

    act(() => result.current.setValue('details', '   '));
    await act(() => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Enter a follow-up note.');
  });

  it('shows a save failure and permits a retry', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadNoteModal>[0]['onSave']>()
      .mockRejectedValueOnce(new Error('Could not save note'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useLeadNoteModal({ onSave }));
    act(() => result.current.setValue('details', details));

    await act(() => result.current.submit());
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Could not save note');

    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });
});
