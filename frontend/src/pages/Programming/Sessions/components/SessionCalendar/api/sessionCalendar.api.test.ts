// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getSessionsCalendarData } from './sessionCalendar.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

const emptyFilters = {
  programIds: [],
  cycleIds: [],
  sessionTypes: [],
  statuses: [],
  search: '',
};

describe('sessionCalendar API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes applied filters and cancellation for the calendar range', () => {
    const signal = new AbortController().signal;

    getSessionsCalendarData(
      {
        filters: { ...emptyFilters, cycleIds: ['cycle-1', 'cycle-2'], programIds: ['program-1'] },
        dateRange: { start: '2026-07-01', end: '2026-08-31' },
      },
      { start: '2026-07-01', end: '2026-08-01' },
      { signal },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/sessions/calendar?start=2026-07-01&end=2026-08-01&programIds=program-1&cycleIds=cycle-1%2Ccycle-2',
      { signal },
    );
  });

  it('clips buffered requests to the applied cycle range and skips disjoint loads', async () => {
    const input = { filters: emptyFilters, dateRange: { start: '2026-08-01', end: '2026-08-31' } };

    getSessionsCalendarData(input, { start: '2026-07-20', end: '2026-08-10' });
    expect(apiClient.get).toHaveBeenCalledWith('/sessions/calendar?start=2026-08-01&end=2026-08-10', undefined);

    vi.mocked(apiClient.get).mockClear();
    expect(await getSessionsCalendarData(input, { start: '2026-09-01', end: '2026-09-30' })).toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });
});
