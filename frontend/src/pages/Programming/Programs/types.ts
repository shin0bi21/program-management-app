import type { Program } from '../../../../../backend/src/features/programming/programs/contracts/program.schemas';

export interface ProgramFilters {
  assignedOnly?: boolean;
}

export type ProgramModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; program: Program };
