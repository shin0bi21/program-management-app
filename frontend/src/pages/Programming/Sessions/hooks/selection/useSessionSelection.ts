import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Session } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

interface UseSessionSelectionOptions {
  programs?: readonly Program[];
  programsReady?: boolean;
}

/**
 * Keeps the selected session and calendar program context synchronized with the URL.
 * @param options.programs - Available programs used to resolve and reconcile program context.
 * @param options.programsReady - Whether program references are authoritative before clearing stale IDs.
 * @example useSessionSelection({ programs, programsReady: true }).selectedSession
 */
export default function useSessionSelection({
  programs = [],
  programsReady = false,
}: UseSessionSelectionOptions = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedRecord, setSelectedRecord] = useState<Session | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);

  const selectedSessionId = searchParams.get('session');
  const selectedSession = selectedRecord && selectedRecord.id === selectedSessionId ? selectedRecord : null;

  useEffect(() => {
    if (programsReady && selectedProgramId && !programs.some(program => program.id === selectedProgramId)) {
      setSelectedProgramId(null);
    }
  }, [programs, programsReady, selectedProgramId]);

  const clearSelectedSession = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('session');
    setSelectedRecord(null);
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  const selectProgram = useCallback((program: Program, source?: 'row' | 'item') => {
    if (source !== 'item') clearSelectedSession();
    setSelectedProgramId(program.id);
  }, [clearSelectedSession]);

  const selectSession = useCallback((session: Session) => {
    const next = new URLSearchParams(searchParams);
    next.set('session', session.id);
    setSelectedProgramId(session.programId);
    setSelectedRecord(session);
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  const removeSelectedSession = useCallback((sessionId: string) => {
    if (selectedSessionId === sessionId) clearSelectedSession();
  }, [clearSelectedSession, selectedSessionId]);

  const syncSelectedSession = useCallback((session: Session) => {
    if (selectedSessionId === session.id) setSelectedRecord(session);
  }, [selectedSessionId]);

  const activeProgramId = selectedSession?.programId ?? selectedProgramId;
  const selectedProgram = programs.find(program => program.id === activeProgramId) ?? null;

  return {
    selectedSessionId,
    selectedSession,
    selectedProgramId: selectedProgram?.id ?? null,
    selectedProgram,
    selectProgram,
    selectSession,
    clearSelectedSession,
    removeSelectedSession,
    syncSelectedSession,
  };
}
