// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getHoursCalendarData } from './hoursCalendar.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursCalendar API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes applied filters and cancellation for the calendar endpoint', () => {
    const signal = new AbortController().signal;

    getHoursCalendarData(
      {
        filters: {
          staffIds: ['staff-1'], categories: ['meeting'], programIds: ['operations', 'program-1'],
          types: ['session', 'regular'], cycleIds: ['cycle-1', 'cycle-2'], search: 'follow up',
        },
        dateRange: { start: '2026-01-01', end: '2026-12-31' },
      },
      { start: '2026-08-01', end: '2026-08-31' },
      { signal },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/hours/calendar?start=2026-08-01&end=2026-08-31&staffIds=staff-1&categories=meeting&programIds=operations%2Cprogram-1&types=session%2Cregular&cycleIds=cycle-1%2Ccycle-2&search=follow+up',
      { signal },
    );
  });

  it('clips buffered calendar requests to the applied date range and skips disjoint loads', async () => {
    const input = {
      filters: { staffIds: [], categories: [], programIds: [], types: [], cycleIds: [], search: '' },
      dateRange: { start: '2026-08-01', end: '2026-08-31' },
    };

    getHoursCalendarData(input, { start: '2026-07-20', end: '2026-08-10' });
    expect(apiClient.get).toHaveBeenCalledWith('/hours/calendar?start=2026-08-01&end=2026-08-10', undefined);

    vi.mocked(apiClient.get).mockClear();
    expect(await getHoursCalendarData(input, { start: '2026-09-01', end: '2026-09-30' })).toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });
});
