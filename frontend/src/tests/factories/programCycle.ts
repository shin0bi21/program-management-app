import type { ProgramCycleAssignment } from '../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';

/**
 * Builds a program's assignment to an active cycle, with no enrollment or attendance yet.
 * @param overrides - Assignment fields supplied by the test scenario.
 * @example makeProgramCycle({ status: 'completed' }) // the program's completed cycle
 */
export function makeProgramCycle(overrides: Partial<ProgramCycleAssignment> = {}): ProgramCycleAssignment {
  return {
    programId: 'program-1',
    program: 'Soft Skills',
    enrollmentRequired: true,
    minAge: 12,
    maxAge: 15,
    cycleId: 'cycle-1',
    cycle: 'Summer 2026',
    startsOn: '2026-07-01',
    endsOn: '2026-09-01',
    status: 'active',
    enrolledCount: 0,
    uniqueAttendeeCount: 0,
    ...overrides,
  };
}
