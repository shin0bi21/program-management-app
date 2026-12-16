import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Program } from '../../../types';
import useProgramModal from './useProgramModal';

type SaveProgram = Parameters<typeof useProgramModal>[0]['onSave'];

const program: Program = {
  id: 'program-1',
  title: 'Soft Skills',
  description: 'Life skills',
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00',
  defaultEndTime: '19:30',
  type: 'youth',
};

describe('useProgramModal', () => {
  it('initializes an edit and saves normalized values with the chosen selectors', async () => {
    const onSave = vi.fn<SaveProgram>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'edit', program: { ...program, title: '  Soft Skills  ', description: '   ' } },
      onSave,
    }));
    expect(result.current.draft).toEqual({
      title: '  Soft Skills  ',
      description: '   ',
      enrollmentRequired: true,
      minAge: '12',
      maxAge: '15',
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });

    await act(() => result.current.selectEnrollmentRequired(false));
    await act(() => result.current.selectDefaultDayOfWeek('thursday'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Soft Skills',
      description: null,
      enrollmentRequired: false,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'thursday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });
  });

  it('clears every schedule default together', async () => {
    const onSave = vi.fn<SaveProgram>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({ target: { mode: 'edit', program }, onSave }));

    await act(() => result.current.selectDefaultDayOfWeek(''));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      defaultDayOfWeek: null,
      defaultStartTime: null,
      defaultEndTime: null,
    }));
  });

  it('rejects a default end time that is not after the start time', async () => {
    const onSave = vi.fn<SaveProgram>();
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'edit', program: { ...program, defaultEndTime: '16:00' } },
      onSave,
    }));

    await act(() => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.statusMessages.error).toBe('Default end time must be after the start time.');
  });
});
