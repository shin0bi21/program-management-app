import type { ProgramWeekday } from '../../../../../backend/src/contracts/programming/programs/program.schemas';
import type { CycleReference, ProgramReference } from '../../../../../backend/src/contracts/referenceData/referenceData.schemas';

export interface Program extends ProgramReference {
  type: 'youth';
  description?: string | null;
  enrollmentRequired: boolean;
  minAge: number | null;
  maxAge: number | null;
  defaultDayOfWeek: ProgramWeekday | null;
  defaultStartTime: string | null;
  defaultEndTime: string | null;
}

export type ProgramTableRow = Program | (ProgramReference & { type: 'internal' });

export interface ProgramFilters {
  assignedOnly?: boolean;
}

export interface ProgramCycleKey {
  programId: Program['id'];
  cycleId: CycleReference['id'];
}

export interface ProgramCycleAssignment
  extends ProgramCycleKey,
  Pick<Program, 'enrollmentRequired' | 'minAge' | 'maxAge'>,
  Pick<CycleReference, 'startsOn' | 'endsOn' | 'state'> {
  program: Program['title'];
  cycle: CycleReference['title'];
  enrolledCount: number;
  uniqueAttendeeCount: number;
}

export type ProgramModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; program: Program };
