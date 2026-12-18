import type { Hours } from '../../../../backend/src/features/staff/hours/contracts/hours.schemas';

/**
 * Builds a complete Hours entry with scenario overrides.
 * @param overrides - Entry fields supplied by the test scenario.
 * @example makeHoursItem({ hours: 2 }) // a two-hour meeting
 */
export function makeHoursItem(overrides: Partial<Hours> = {}): Hours {
  let type = overrides.type ?? 'regular';
  if (!overrides.type && overrides.sessionId) type = 'session';

  return {
    type,
    id: 'hours-1',
    staffId: 'staff-1',
    firstName: 'Zoe',
    lastName: 'Wilson',
    date: '2026-08-19',
    cycleStartsOn: '2026-07-01',
    cycleEndsOn: '2026-09-01',
    programId: 'program-1',
    program: 'Operations',
    cycleId: 'cycle-1',
    cycle: 'Summer 2026',
    category: 'meeting',
    categoryLabel: 'Meeting',

    sessionId: null,
    sessionTitle: null,
    hours: 1,
    note: 'Team meeting',
    ...overrides,
  };
}
