import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeProgramSession } from '../../../../../tests/factories/session';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import useSessionSelection from './useSessionSelection';

const programs: Program[] = [{
  id: 'program-1', title: 'Soft Skills', description: null, defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00', defaultEndTime: '19:30', type: 'youth',
  enrollmentRequired: true, minAge: 12, maxAge: 15, categoryIds: ['session', 'planning_prep'],
}];

describe('useSessionSelection', () => {
  it('keeps the clicked session as selection context, derives its program, and follows saves', () => {
    const { result } = renderSelection();
    const session = makeProgramSession({ id: 'session-2', programId: programs[0].id });

    act(() => result.current.selectSession(session));
    expect(result.current.selectedSession).toEqual(session);
    expect(result.current.selectedSessionId).toBe(session.id);
    expect(result.current.selectedProgram).toEqual(programs[0]);

    const saved = makeProgramSession({ id: session.id, title: 'Updated title', programId: programs[0].id });
    act(() => result.current.syncSelectedSession(saved));
    expect(result.current.selectedSession).toEqual(saved);

    // Syncing an unrelated session leaves the active selection unchanged.
    act(() => result.current.syncSelectedSession(makeProgramSession({ id: 'session-99' })));
    expect(result.current.selectedSession).toEqual(saved);
  });

  it('preserves session selection on item row clicks, clears it on direct program clicks, and clears removed programs', () => {
    const { result, rerender } = renderSelection();
    const session = makeProgramSession({ programId: programs[0].id });
    act(() => result.current.selectSession(session));

    act(() => result.current.selectProgram(programs[0], 'item'));
    expect(result.current.selectedSession).toEqual(session);
    expect(result.current.selectedProgramId).toBe(programs[0].id);

    act(() => result.current.selectProgram(programs[0]));
    expect(result.current.selectedSession).toBeNull();
    expect(result.current.selectedSessionId).toBeNull();
    expect(result.current.selectedProgramId).toBe(programs[0].id);

    rerender({ programs: [], programsReady: true });
    expect(result.current.selectedProgramId).toBeNull();
  });

  it('clears the selection when its session is removed', () => {
    const { result } = renderSelection();
    const session = makeProgramSession();
    act(() => result.current.selectSession(session));

    act(() => result.current.removeSelectedSession('other-session'));
    expect(result.current.selectedSession).toEqual(session);

    act(() => result.current.removeSelectedSession(session.id));
    expect(result.current.selectedSession).toBeNull();
    expect(result.current.selectedSessionId).toBeNull();
  });
});

function renderSelection(initialProps: { programs?: Program[]; programsReady?: boolean } = { programs, programsReady: true }) {
  return renderHook((props: { programs?: Program[]; programsReady?: boolean }) => useSessionSelection(props), { initialProps });
}
