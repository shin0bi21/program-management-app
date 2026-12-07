import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Program } from '../../../types';
import useProgramModal from './useProgramModal';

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
  beforeEach(() => vi.clearAllMocks());

  it('normalizes a new program and delegates to onSave', async () => {
    const onSave = vi.fn<Parameters<typeof useProgramModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'add' },
      onSave,
    }));
    act(() => {
      result.current.setValue('title', '  Job Readiness  ');
      result.current.setValue('defaultDayOfWeek', 'tuesday');
      result.current.setValue('defaultStartTime', '17:00');
      result.current.setValue('defaultEndTime', '19:30');
      result.current.setValue('enrollmentRequired', true);
      result.current.setValue('description', '   ');
      result.current.setValue('minAge', '16');
      result.current.setValue('maxAge', '19');
    });

    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Job Readiness',
      description: null,
      enrollmentRequired: true,
      minAge: 16,
      maxAge: 19,
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });
  });

  it('initializes and submits updates for an existing program', async () => {
    const onSave = vi.fn<Parameters<typeof useProgramModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'edit', program },
      onSave,
    }));
    expect(result.current.draft).toEqual({
      title: 'Soft Skills',
      description: 'Life skills',
      enrollmentRequired: true,
      minAge: '12',
      maxAge: '15',
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });
    act(() => result.current.setValue('enrollmentRequired', false));

    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Soft Skills',
      description: 'Life skills',
      enrollmentRequired: false,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });
  });

  it.each([
    ['12', '', 'Minimum and maximum age must both be provided.'],
    ['12.5', '15', 'Ages must be whole numbers from 0 to 30.'],
    ['12', '31', 'Ages must be whole numbers from 0 to 30.'],
    ['16', '15', 'Minimum age cannot be greater than maximum age.'],
  ])('rejects invalid age values %s and %s', async (minAge, maxAge, message) => {
    const onSave = vi.fn<Parameters<typeof useProgramModal>[0]['onSave']>();
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'add' },
      onSave,
    }));
    act(() => {
      result.current.setValue('title', 'Job Readiness');
      result.current.setValue('minAge', minAge);
      result.current.setValue('maxAge', maxAge);
    });

    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe(message);
  });

  it('rejects a default end time that is not after the start time', async () => {
    const onSave = vi.fn<Parameters<typeof useProgramModal>[0]['onSave']>();
    const { result } = renderHook(() => useProgramModal({ target: { mode: 'edit', program }, onSave }));
    act(() => result.current.setValue('defaultEndTime', '16:00'));

    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.statusMessages.error).toBe('Default end time must be after the start time.');
  });

  it('reports a save failure and allows retry', async () => {
    const onSave = vi.fn<Parameters<typeof useProgramModal>[0]['onSave']>()
      .mockRejectedValueOnce(new Error('Program title already exists'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'add' },
      onSave,
    }));
    act(() => {
      result.current.setValue('title', 'Soft Skills');
      result.current.setValue('defaultDayOfWeek', 'tuesday');
      result.current.setValue('defaultStartTime', '17:00');
      result.current.setValue('defaultEndTime', '19:30');
    });

    await act(async () => result.current.submit());
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Program title already exists');

    await act(async () => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });
});
