// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getSessionTableData } from './sessionTable.api';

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

  it('serializes applied filters and cursor pagination', () => {
    const signal = new AbortController().signal;

    getSessionTableData(
      {
        programIds: ['program-1'],
        cycleIds: ['cycle-1', 'cycle-2'],
        sessionTypes: ['Regular'],
        statuses: ['upcoming'],
        search: 'workshop',
      },
      { signal },
      { key: 'date', direction: 'asc', cursor: 'cursor-1' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/sessions?programIds=program-1&cycleIds=cycle-1%2Ccycle-2&sessionTypes=Regular&statuses=upcoming&search=workshop&sort=date&direction=asc&cursor=cursor-1',
      { signal },
    );
  });

  it('omits empty filters', () => {
    getSessionTableData(
      emptyFilters,
      undefined,
      { key: 'date', direction: 'asc' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/sessions?sort=date&direction=asc',
      undefined,
    );
  });
});
