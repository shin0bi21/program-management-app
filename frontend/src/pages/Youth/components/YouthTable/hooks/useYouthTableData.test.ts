import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';
import { getYouthTableData } from '../api/youthTable.api';
import useYouthTableData from './useYouthTableData';

vi.mock('../../../../../query/hooks/useInfiniteListQuery', () => ({ default: vi.fn(() => ({ rows: [] })) }));
vi.mock('../api/youthTable.api', () => ({ getYouthTableData: vi.fn() }));

describe('useYouthTableData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [], nextCursor: null } as never);
  });

  it('extends the supplied table key and forwards filters, sorting, and cancellation', async () => {
    const filters = { search: 'avery', programIds: [], cycleIds: ['cycle-1'], schoolIds: [] };
    const sorting = { key: 'lastName' as const, direction: 'desc' as const };
    renderHook(() => useYouthTableData(['youth', 'table'], filters, sorting));

    const options = vi.mocked(useInfiniteListQuery).mock.lastCall![0];
    expect(options.queryKey).toEqual(['youth', 'table', filters, sorting]);

    const signal = new AbortController().signal;
    await options.queryFn({ signal, pageParam: 'cursor-2' } as Parameters<typeof options.queryFn>[0]);
    expect(getYouthTableData).toHaveBeenLastCalledWith(filters, { signal }, { ...sorting, cursor: 'cursor-2' });
  });
});
