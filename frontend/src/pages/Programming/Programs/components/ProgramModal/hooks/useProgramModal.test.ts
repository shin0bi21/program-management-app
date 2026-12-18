import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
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

const wrapper = () => createQueryClientWrapper(createTestQueryClient());

describe('useProgramModal', () => {
  it('initializes an edit and saves it with the chosen selectors', async () => {
    const onSave = vi.fn<SaveProgram>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({
      target: { mode: 'edit', program: { ...program, title: 'Soft Skills', description: '' } },
      onSave,
    }), { wrapper: wrapper() });
    expect(result.current.draft).toEqual({
      title: 'Soft Skills',
      description: '',
      enrollmentRequired: true,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    });

    await act(() => result.current.selectEnrollmentRequired(false));
    await act(() => result.current.selectDefaultDayOfWeek('thursday'));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      title: 'Soft Skills',
      description: null,
      enrollmentRequired: false,
      minAge: 12,
      maxAge: 15,
      defaultDayOfWeek: 'thursday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
    }));
  });

  it('clears every schedule default together', async () => {
    const onSave = vi.fn<SaveProgram>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramModal({ target: { mode: 'edit', program }, onSave }), { wrapper: wrapper() });

    await act(() => result.current.selectDefaultDayOfWeek(''));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      defaultDayOfWeek: null,
      defaultStartTime: null,
      defaultEndTime: null,
    })));
  });
});
