import type { CycleReference, ProgramReference } from '../../../common/features/referenceData/api/referenceData.api';

export const PROGRAM_WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
export type ProgramWeekday = (typeof PROGRAM_WEEKDAYS)[number];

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
export type ProgramSaveInput = Partial<Omit<Program, 'id' | 'type'>>;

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

export interface ProgramCycleAssignmentsState {
  assignments: ProgramCycleAssignment[];
  loading: boolean;
  ready: boolean;
  error: string;
  refresh: () => Promise<void>;
}

export type ProgramModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; program: Program };
