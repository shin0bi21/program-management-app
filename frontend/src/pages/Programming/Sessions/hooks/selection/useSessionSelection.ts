import { useCallback, useEffect, useState } from 'react';
import type { Session } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

interface UseSessionSelectionOptions {
  programs?: readonly Program[];
  programsReady?: boolean;
}

/**
 * Keeps the selected session and calendar program context across views and filter changes.
 * @param options.programs - Available programs used to resolve and reconcile program context.
 * @param options.programsReady - Whether program references are authoritative before clearing stale IDs.
 * @example useSessionSelection({ programs, programsReady: true }).selectedSession
 */
export default function useSessionSelection({
  programs = [],
  programsReady = false,
}: UseSessionSelectionOptions = {}) {
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);

  useEffect(() => {
    if (programsReady && selectedProgramId && !programs.some(program => program.id === selectedProgramId)) {
      setSelectedProgramId(null);
    }
  }, [programs, programsReady, selectedProgramId]);

  const selectProgram = useCallback((program: Program, source?: 'row' | 'item') => {
    if (source !== 'item') setSelectedSession(null);
    setSelectedProgramId(program.id);
  }, []);

  const selectSession = useCallback((session: Session) => {
    setSelectedProgramId(session.programId);
    setSelectedSession(session);
  }, []);

  const removeSelectedSession = useCallback((sessionId: string) => {
    setSelectedSession(current => current?.id === sessionId ? null : current);
  }, []);

  const syncSelectedSession = useCallback((session: Session) => {
    setSelectedSession(current => current?.id === session.id ? session : current);
  }, []);

  const activeProgramId = selectedSession?.programId ?? selectedProgramId;
  const selectedProgram = programs.find(program => program.id === activeProgramId) ?? null;

  return {
    selectedSessionId: selectedSession?.id ?? null,
    selectedSession,
    selectedProgramId: selectedProgram?.id ?? null,
    selectedProgram,
    selectProgram,
    selectSession,
    removeSelectedSession,
    syncSelectedSession,
  };
}
