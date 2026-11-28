import type { PropsWithChildren } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { makeProgramSession } from '../../../../../tests/factories/session';
import type { Program } from '../../../Programs/types';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import useSessionSelection from './useSessionSelection';

const programs: Program[] = [{
  id: 'program-1', title: 'Soft Skills', description: null, defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00', defaultEndTime: '19:30', timezone: 'America/Toronto',
  enrollmentRequired: true, minAge: 12, maxAge: 15,
}];

function renderSelection(initialProps: { programs?: Program[]; programsReady?: boolean } = { programs, programsReady: true }) {
  const client = createTestQueryClient();
  const QueryProvider = createQueryClientWrapper(client);
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryProvider><MemoryRouter initialEntries={['/programming/sessions?session=session-1']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{children}</MemoryRouter></QueryProvider>;
  }
  return {
    client,
    ...renderHook(
      (props: { programs?: Program[]; programsReady?: boolean }) => ({
        selection: useSessionSelection(props),
        navigate: useNavigate(),
      }),
      { initialProps, wrapper: Wrapper },
    ),
  };
}

describe('useSessionSelection', () => {
  it('receives the loaded URL target and follows subsequent saves', async () => {
    const { result } = renderSelection();
    expect(result.current.selection.selectedSession).toBeNull();
    const session = makeProgramSession();
    act(() => result.current.selection.syncSelectedSession(session));
    await waitFor(() => expect(result.current.selection.selectedSession).toEqual(session));

    const saved = makeProgramSession({ title: 'Updated title' });
    act(() => result.current.selection.syncSelectedSession(saved));
    await waitFor(() => expect(result.current.selection.selectedSession).toEqual(saved));
    expect(result.current.selection.selectedSessionId).toBe(session.id);
  });

  it('keeps the clicked row as selection context and derives its program', async () => {
    const { result } = renderSelection();
    const next = makeProgramSession({ id: 'session-2', programId: programs[0].id });
    act(() => { result.current.selection.selectSession(next); });
    await waitFor(() => expect(result.current.selection.selectedSession).toEqual(next));
    expect(result.current.selection.selectedSessionId).toBe(next.id);
    expect(result.current.selection.selectedProgram).toEqual(programs[0]);
  });

  it('preserves session selection on item row clicks, clears it on direct program clicks, and clears removed programs', () => {
    const { result, rerender } = renderSelection();
    const session = makeProgramSession({ programId: programs[0].id });
    act(() => result.current.selection.selectSession(session));

    act(() => result.current.selection.selectProgram(programs[0], 'item'));
    expect(result.current.selection.selectedSession).toEqual(session);
    expect(result.current.selection.selectedProgramId).toBe(programs[0].id);

    act(() => result.current.selection.selectProgram(programs[0]));
    expect(result.current.selection.selectedSession).toBeNull();
    expect(result.current.selection.selectedSessionId).toBe('');
    expect(result.current.selection.selectedProgramId).toBe(programs[0].id);

    rerender({ programs: [], programsReady: true });
    expect(result.current.selection.selectedProgramId).toBeNull();
  });

  it('removes a deleted selection from the URL', async () => {
    const { result } = renderSelection();
    act(() => result.current.selection.syncSelectedSession(makeProgramSession()));
    act(() => { result.current.selection.removeSelectedSession('session-1'); });
    await waitFor(() => expect(result.current.selection.selectedSession).toBeNull());
    expect(result.current.selection.selectedSessionId).toBe('');
  });

  it('clears a session restored through navigation', () => {
    const { result } = renderSelection();
    act(() => result.current.navigate('?session=restored-session'));
    act(() => result.current.selection.clearSelectedSession());
    expect(result.current.selection.selectedSessionId).toBe('');
  });
});
