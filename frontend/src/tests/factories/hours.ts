import type { Hours } from '../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

/**
 * Builds a complete Hours entry with scenario overrides.
 * @param overrides - Entry fields supplied by the test scenario.
 * @example makeHoursItem({ hours: 2 }) // a two-hour meeting
 */
export function makeHoursItem(overrides: Partial<Hours> = {}): Hours {
  return {
    id: 'hours-1',
    staffId: 'staff-1',
    firstName: 'Zoe',
    lastName: 'Wilson',
    date: '2026-08-19',
    programId: 'program-1',
    program: 'Operations',
    cycle: 'Summer 2026',
    category: 'meeting',
    categoryLabel: 'Meeting',

    hours: 1,
    note: 'Team meeting',
    createdAt: '2026-08-19T17:00:00.000Z',
    writable: true,
    ...overrides,
  };
}
