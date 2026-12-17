import type { Program } from '../../../../../backend/src/contracts/programming/programs/program.schemas';

export interface ProgramFilters {
  assignedOnly?: boolean;
}

export type ProgramModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; program: Program };
