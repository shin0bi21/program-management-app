import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import useProgramSelection from './useProgramSelection';

const program: Program = {
  id: 'program-1', title: 'Soft Skills', description: null, type: 'youth', enrollmentRequired: true,
  minAge: 12, maxAge: 15, defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30',
  categoryIds: ['session'],
};

describe('useProgramSelection', () => {
  it('keeps the clicked program and updates only the selected program', () => {
    const { result } = renderHook(() => useProgramSelection());

    act(() => result.current.selectProgram(program));
    expect(result.current.selectedProgram).toEqual(program);
    expect(result.current.selectedProgramId).toBe(program.id);

    act(() => result.current.updateSelectedProgram({ ...program, id: 'another-program' }));
    expect(result.current.selectedProgram).toEqual(program);

    const savedProgram = { ...program, title: 'Updated Skills' };
    act(() => result.current.updateSelectedProgram(savedProgram));
    expect(result.current.selectedProgram).toEqual(savedProgram);
  });
});
