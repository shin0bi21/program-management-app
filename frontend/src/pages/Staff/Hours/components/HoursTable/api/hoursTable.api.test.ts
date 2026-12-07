// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getHoursTableData } from './hoursTable.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes list filters, date bounds, and cursor pagination', () => {
    const signal = new AbortController().signal;

    getHoursTableData({
      filters: {
        staffIds: ['staff-1'],
        categories: ['outreach'],
        programIds: ['program-1'],
        types: ['session'],
        cycleIds: ['cycle-1', 'cycle-2'],
        search: 'follow up',
      },
      dateRange: { start: '2026-02-01', end: '2026-04-30' },
    }, { signal }, {
      key: 'date',
      direction: 'desc',
      cursor: 'cursor-1',
    });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/hours/table?sort=date&direction=desc&cursor=cursor-1&staffIds=staff-1&categories=outreach&programIds=program-1&types=session&cycleIds=cycle-1%2Ccycle-2&search=follow+up&start=2026-02-01&end=2026-04-30',
      { signal },
    );
  });
});
