import type { Program } from '../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

/**
 * Builds a complete youth program with enrollment, an age range and a weekly schedule.
 * @param overrides - Program fields supplied by the test scenario.
 * @example makeProgram({ title: 'Art' }) // a youth program named Art
 */
export function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'program-1',
    title: 'Soft Skills',
    description: null,
    type: 'youth',
    enrollmentRequired: true,
    minAge: 12,
    maxAge: 15,
    defaultDayOfWeek: 'tuesday',
    defaultStartTime: '17:00',
    defaultEndTime: '19:30',
    categoryIds: ['session', 'planning_prep'],
    ...overrides,
  };
}
