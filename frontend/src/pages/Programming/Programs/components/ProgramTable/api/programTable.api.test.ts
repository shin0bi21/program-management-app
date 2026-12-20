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

    expect(await getProgramTableData('assigned', { signal }, 'previous')).toBe(page);
    expect(apiClient.get).toHaveBeenCalledWith('/programs/list?scope=assigned&cursor=previous', { signal });

    getProgramTableData(undefined, undefined);
    expect(apiClient.get).toHaveBeenLastCalledWith('/programs/list', undefined);
  });
});
