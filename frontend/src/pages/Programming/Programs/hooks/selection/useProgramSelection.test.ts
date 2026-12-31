import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeProgram } from '../../../../../tests/factories/program';
import useProgramSelection from './useProgramSelection';

const program = makeProgram();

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
