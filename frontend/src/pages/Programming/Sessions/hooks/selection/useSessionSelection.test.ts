import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { makeProgram } from '../../../../../tests/factories/program';
import { makeProgramSession } from '../../../../../tests/factories/session';
import useSessionSelection from './useSessionSelection';

const programs = [makeProgram(), makeProgram({ id: 'program-2' })];
const session = makeProgramSession({ programId: 'program-2' });

describe('useSessionSelection', () => {
  it('starts with no program, then follows the clicked session or program', () => {
    const { result } = renderSelection();
    expect(result.current.selectedProgram).toBeNull();

    act(() => result.current.selectRecord(session));
    expect(result.current.selectedRecord).toBe(session);
    expect(result.current.selectedProgram).toBe(programs[1]);

    act(() => result.current.selectProgram(programs[0]));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedProgram).toBe(programs[0]);
  });

  it('follows the selected session to a new program and stays there after a delete', () => {
    const { result } = renderSelection();
    act(() => result.current.selectRecord({ ...session, programId: 'program-1' }));

    act(() => result.current.updateSelectedRecord(session));
    expect(result.current.selectedProgram).toBe(programs[1]);

    act(() => result.current.removeSelectedRecord(session.id));
    expect(result.current.selectedRecord).toBeNull();
    expect(result.current.selectedProgram).toBe(programs[1]);
  });
});

/** Selects among two programs. */
function renderSelection() {
  return renderHook(() => useSessionSelection({ programs }));
}
