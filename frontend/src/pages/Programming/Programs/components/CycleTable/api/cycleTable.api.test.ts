// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../../../../http/client';
import { getCycleTableData } from './cycleTable.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('cycleTable API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('serializes table pagination and forwards cancellation', () => {
    const signal = new AbortController().signal;
    getCycleTableData({ signal }, { key: 'title', direction: 'asc', cursor: 'next-page' });

    expect(apiClient.get).toHaveBeenCalledWith('/cycles/list?sort=title&direction=asc&cursor=next-page', { signal });
  });
});
