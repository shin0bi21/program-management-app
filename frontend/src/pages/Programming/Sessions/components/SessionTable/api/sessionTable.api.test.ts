// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getSessionsTableData } from './sessionTable.api';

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

describe('sessionTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes applied filters, inclusive cycle dates, and cursor pagination', () => {
    const signal = new AbortController().signal;

    getSessionsTableData(
      {
        filters: {
          programIds: ['program-1'],
          cycleIds: ['cycle-1', 'cycle-2'],
          sessionTypes: ['Regular'],
          statuses: ['upcoming'],
          search: 'workshop',
        },
        dateRange: { start: '2026-03-08', end: '2026-03-08' },
      },
      { signal },
      { key: 'date', direction: 'asc', cursor: 'cursor-1' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/sessions?start=2026-03-08&end=2026-03-08&programIds=program-1&cycleIds=cycle-1%2Ccycle-2&sessionTypes=Regular&statuses=upcoming&search=workshop&sort=date&direction=asc&paginate=true&cursor=cursor-1',
      { signal },
    );
  });

  it('omits empty filters while preserving required date bounds', () => {
    getSessionsTableData(
      { filters: emptyFilters, dateRange: { start: '2026-03-01', end: '2026-03-31' } },
      undefined,
      { key: 'date', direction: 'asc' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/sessions?start=2026-03-01&end=2026-03-31&sort=date&direction=asc&paginate=true',
      undefined,
    );
  });
});
