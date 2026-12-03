import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import { getCycleTableData } from '../api/cycleTable.api';
import { CYCLE_TABLE_QUERY_KEY } from '../queryKeys';
import useCycleTableData from './useCycleTableData';

vi.mock('../../../../../../query/hooks/useInfiniteListQuery', () => ({ default: vi.fn(() => ({ rows: [] })) }));
vi.mock('../api/cycleTable.api', () => ({ getCycleTableData: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCycleTableData).mockResolvedValue({ rows: [], nextCursor: null });
});

it('keys the cycle list and forwards the domain request', async () => {
  renderHook(() => useCycleTableData());
  const options = vi.mocked(useInfiniteListQuery).mock.calls[0][0];
  const signal = new AbortController().signal;

  expect(options.queryKey).toEqual([...CYCLE_TABLE_QUERY_KEY, { key: 'startsOn', direction: 'desc' }]);

  await options.queryFn({ signal, pageParam: 'next-page' } as Parameters<typeof options.queryFn>[0]);

  expect(getCycleTableData).toHaveBeenCalledWith(
    { signal },
    { key: 'startsOn', direction: 'desc', cursor: 'next-page' },
  );
});
