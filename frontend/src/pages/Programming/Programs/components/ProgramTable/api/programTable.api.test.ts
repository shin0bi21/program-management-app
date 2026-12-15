// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getProgramTableData } from './programTable.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('programTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes table pagination and scope while forwarding cancellation and the cursor envelope', async () => {
    const signal = new AbortController().signal;
    const page = { rows: [], nextCursor: 'next' };
    vi.mocked(apiClient.get).mockResolvedValueOnce(page);

    expect(await getProgramTableData({ assignedOnly: true }, { signal }, { key: 'title', direction: 'asc', cursor: 'previous' })).toBe(page);
    expect(apiClient.get).toHaveBeenCalledWith('/programs/list?sort=title&direction=asc&scope=assigned&cursor=previous', { signal });

    getProgramTableData({}, undefined, { key: 'title', direction: 'desc' });
    expect(apiClient.get).toHaveBeenLastCalledWith('/programs/list?sort=title&direction=desc', undefined);
  });
});
