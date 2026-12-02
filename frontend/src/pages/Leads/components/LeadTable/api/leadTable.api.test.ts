// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../http/client';
import { getLeadsTableData } from './leadTable.api';

vi.mock('../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('leadTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes filters, sorting, pagination, and cancellation options', () => {
    const options = { signal: new AbortController().signal };

    getLeadsTableData(
      { search: ' Avery ', statuses: ['new', 'eligible'], programIds: ['program-1'], submitterRoles: ['parent', 'youth'] },
      options,
      { key: 'created', direction: 'desc', cursor: 'cursor-2' },
    );

    expect(apiClient.get).toHaveBeenCalledWith(
      '/leads?search=Avery&statuses=new%2Celigible&programIds=program-1&submitterRoles=parent%2Cyouth&sort=created&direction=desc&paginate=true&cursor=cursor-2',
      options,
    );
  });
});
