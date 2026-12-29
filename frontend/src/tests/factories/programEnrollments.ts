import type { ProgramEnrollmentYouth } from '../../../../backend/src/features/programming/programs/enrollments/contracts/programEnrollments.schemas';

export function makeProgramEnrollmentYouth(overrides: Partial<ProgramEnrollmentYouth> = {}): ProgramEnrollmentYouth {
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
