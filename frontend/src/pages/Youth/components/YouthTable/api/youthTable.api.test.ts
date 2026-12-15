// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../http/client';
import { getYouthTableData } from './youthTable.api';

vi.mock('../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('youthTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes filters, sorting, pagination, and cancellation options', () => {
    const options = { signal: new AbortController().signal };

    getYouthTableData({
      search: '  Alex + Lee  ',
      programIds: ['program-1'],
      cycleIds: ['cycle-1', 'cycle-2'],
      schoolIds: ['school-1', 'school-2'],
    }, options, {
      key: 'firstName',
      direction: 'asc',
      cursor: 'cursor-1',
    });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/youth?search=Alex+%2B+Lee&programIds=program-1&cycleIds=cycle-1%2Ccycle-2&schoolIds=school-1%2Cschool-2&sort=firstName&direction=asc&paginate=true&cursor=cursor-1',
      options,
    );
  });
});
