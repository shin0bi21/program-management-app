import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Program, SetProgramInput } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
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
  categoryIds: ['session', 'planning_prep'],
  type: 'youth',
};

describe('useProgramModal', () => {
  it('initializes an edit and saves it with the chosen selectors', async () => {
    const onSave = vi.fn<(input: SetProgramInput) => void>();
    const { result } = renderHook(() => useProgramModal({
      program: { ...program, description: '' },
    }));
    expect(result.current.draft).toEqual({
      title: 'Soft Skills',
      description: '',
      enrollmentRequired: true,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
      categoryIds: ['session', 'planning_prep'],
    });

    await act(() => result.current.selectEnrollmentRequired(false));
    await act(() => result.current.selectDefaultDayOfWeek('thursday'));
    await act(() => result.current.handleSubmit(onSave)());

    expect(onSave.mock.lastCall?.[0]).toEqual({
      title: 'Soft Skills',
      description: null,
      enrollmentRequired: false,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'thursday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
      categoryIds: ['session', 'planning_prep'],
    });
  });

  it('clears every schedule default together', async () => {
    const onSave = vi.fn<(input: SetProgramInput) => void>();
    const { result } = renderHook(() => useProgramModal({ program }));

    await act(() => result.current.selectDefaultDayOfWeek(''));
    await act(() => result.current.handleSubmit(onSave)());

    expect(onSave.mock.lastCall?.[0]).toEqual(expect.objectContaining({
      defaultDayOfWeek: null,
      defaultStartTime: null,
      defaultEndTime: null,
    }));
  });
});
