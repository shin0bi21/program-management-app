import type { ProgramRosterYouth } from '../../../../backend/src/features/programming/programs/roster/contracts/programRoster.schemas';

export function makeProgramRosterYouth(overrides: Partial<ProgramRosterYouth> = {}): ProgramRosterYouth {
  return {
    id: 'youth-1',
    firstName: 'Jamie',
    lastName: 'Test',
    dateOfBirth: null,
    age: null,
    schoolName: null,
    programCycles: [],
    ...overrides,
  };
}
