// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import { getUserTableData } from '../api/userTable.api';
import useUserTableData from './useUserTableData';

vi.mock('../../../../../../query/hooks/useInfiniteListQuery', () => ({ default: vi.fn(() => ({ rows: [] })) }));
vi.mock('../api/userTable.api', () => ({ getUserTableData: vi.fn() }));

describe('useUserTableData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [], nextCursor: null });
  });

  it('configures the account table key and forwards filters, sorting, and cancellation', async () => {
    const baseKey = ['accounts', 'table', 'staff'];
    const filters = { search: 'alice', roles: ['staff' as const], statuses: ['active' as const] };
    const sorting = { key: 'name' as const, direction: 'asc' as const };
    useUserTableData(baseKey, filters, sorting);

    const options = vi.mocked(useInfiniteListQuery).mock.lastCall![0];
    expect(options.queryKey).toEqual([...baseKey, filters, sorting]);

    const signal = new AbortController().signal;
    await options.queryFn({ signal, pageParam: 'cursor-2' } as Parameters<typeof options.queryFn>[0]);
    expect(getUserTableData).toHaveBeenLastCalledWith(
      filters, { signal }, { ...sorting, cursor: 'cursor-2' },
    );
  });
});
