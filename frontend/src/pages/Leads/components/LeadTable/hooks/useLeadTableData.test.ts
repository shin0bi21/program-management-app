import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';
import { getLeadsTableData } from '../api/leadTable.api';
import useLeadTableData from './useLeadTableData';

vi.mock('../../../../../query/hooks/useInfiniteListQuery', () => ({ default: vi.fn(() => ({ rows: [] })) }));
vi.mock('../api/leadTable.api', () => ({ getLeadsTableData: vi.fn() }));

describe('useLeadTableData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLeadsTableData).mockResolvedValue({ rows: [], nextCursor: null });
  });

  it('configures the lead table key and forwards filters, sorting, and cancellation', async () => {
    const baseKey = ['leads', 'table', 'external'];
    const filters = {
      search: 'avery',
      origins: ['external' as const],
      statuses: ['new' as const],
      programIds: ['program-1'],
      submitterRoles: [],
    };
    const sorting = { key: 'created' as const, direction: 'desc' as const };
    renderHook(() => useLeadTableData(baseKey, filters, sorting));

    const options = vi.mocked(useInfiniteListQuery).mock.lastCall![0];
    expect(options.queryKey).toEqual([...baseKey, filters, sorting]);

    const signal = new AbortController().signal;
    await options.queryFn({ signal, pageParam: 'cursor-2' } as Parameters<typeof options.queryFn>[0]);
    expect(getLeadsTableData).toHaveBeenLastCalledWith(
      filters, { signal }, { ...sorting, cursor: 'cursor-2' },
    );
  });
});
