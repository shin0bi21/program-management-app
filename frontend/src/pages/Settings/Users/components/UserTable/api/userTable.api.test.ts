// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUserTableData } from './userTable.api';
import { apiClient } from '../../../../../../http/client';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('userTable API', () => {
  beforeEach(() => vi.mocked(apiClient.get).mockReset());

  it('serializes account filters into the backend query contract', () => {
    const options = { signal: new AbortController().signal };
    getUserTableData(
      { search: 'Alex + Lee', roles: ['admin', 'staff'], statuses: ['active', 'invited'] },
      options,
      { key: 'name', direction: 'asc', cursor: 'cursor-2' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/accounts?search=Alex+%2B+Lee&roles=admin%2Cstaff&statuses=active%2Cinvited&sort=name&direction=asc&paginate=true&cursor=cursor-2',
      options,
    );
  });

  it('omits empty filters', () => {
    getUserTableData({ search: '  ', roles: [], statuses: [] }, undefined, { key: 'name', direction: 'asc' });
    expect(apiClient.get).toHaveBeenCalledWith('/accounts?sort=name&direction=asc&paginate=true', undefined);
  });
});
