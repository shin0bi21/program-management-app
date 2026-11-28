import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import { getSessionsTableData } from '../api/sessionTable.api';
import { useSessionTableData } from './useSessionTableData';

vi.mock('../../../../../../query/hooks/useInfiniteListQuery', () => ({ default: vi.fn(() => ({ rows: [] })) }));
vi.mock('../api/sessionTable.api', () => ({ getSessionsTableData: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionsTableData).mockResolvedValue({ rows: [], nextCursor: null });
});

it('keys every session control and forwards the domain request', async () => {
  const queryKey = ['sessions', 'table'];
  const filters = {
    programIds: ['program-1'], cycleIds: ['cycle-1', 'cycle-2'], sessionTypes: ['Regular' as const],
    statuses: ['upcoming' as const], search: 'communication',
  };
  const dateRange = { start: '2026-01-01', end: '2026-12-31' };
  const sorting = { key: 'date' as const, direction: 'desc' as const };
  const { rerender } = renderHook(({ enabled }) => useSessionTableData(queryKey, filters, dateRange, sorting, enabled), {
    initialProps: { enabled: false },
  });
  const options = vi.mocked(useInfiniteListQuery).mock.calls[0][0];
  const signal = new AbortController().signal;

  expect(options.enabled).toBe(false);
  expect(options.queryKey).toEqual([...queryKey, filters, dateRange, sorting]);
  rerender({ enabled: true });
  expect(vi.mocked(useInfiniteListQuery).mock.lastCall![0].enabled).toBe(true);

  await options.queryFn({ signal, pageParam: 'cursor-2' } as Parameters<typeof options.queryFn>[0]);

  expect(getSessionsTableData).toHaveBeenCalledWith(
    { filters, dateRange },
    { signal },
    { ...sorting, cursor: 'cursor-2' },
  );
});
