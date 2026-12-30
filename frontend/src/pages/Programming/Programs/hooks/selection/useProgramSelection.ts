import { useCallback, useState } from 'react';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';

/**
 * Keeps the clicked program as dashboard context.
 * @example selection.selectProgram(row) // the overview shows this program
 */
export default function useProgramSelection() {
  const [selectedProgram, setSelectedProgram] = useState<ProgramTableRow | null>(null);

  const selectProgram = useCallback((program: ProgramTableRow | null) => setSelectedProgram(program), []);
  const updateSelectedProgram = useCallback((program: Program) => {
    setSelectedProgram(current => current?.id === program.id ? program : current);
  }, []);

  return {
    selectedProgram,
    selectedProgramId: selectedProgram?.id ?? null,
    selectProgram,
    updateSelectedProgram,
  };
}
