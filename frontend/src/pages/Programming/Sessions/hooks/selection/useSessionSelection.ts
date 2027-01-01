import { useCallback, useEffect, useState } from 'react';

import useRecordSelection from '../../../../../common/components/PageContainer/hooks/useRecordSelection';
import type { Session } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

interface UseSessionSelectionOptions {
  programs: readonly Program[];
}

/**
 * Keeps the clicked session and its program, starting with neither.
 * @param options - Programs available on the page.
 * @example useSessionSelection({ programs }).selectedProgram
 */
export default function useSessionSelection({ programs }: UseSessionSelectionOptions) {
  const selection = useRecordSelection<Session>();
  const { selectedRecord, selectRecord } = selection;
  const [programId, setProgramId] = useState<string | null>(null);

  // The program stays selected after its session is deleted.
  useEffect(() => {
    if (selectedRecord) setProgramId(selectedRecord.programId);
  }, [selectedRecord]);

  const selectProgram = useCallback((program: Program) => {
    setProgramId(program.id);
    selectRecord(null);
  }, [selectRecord]);

  const selectedProgramId = selectedRecord?.programId ?? programId;
  const selectedProgram = programs.find(program => program.id === selectedProgramId) ?? null;

  return { ...selection, selectedProgram, selectProgram };
}
