import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAssignedTasks } from '../../../../api/tasks.api';
import { makeTask } from '../../../../../../../tests/factories/task';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../../tests/queryClientTestUtils';
import useTaskOverviewData from './useTaskOverviewData';

vi.mock('../../../../api/tasks.api', () => ({
  getAssignedTasks: vi.fn(),
}));

describe('useTaskOverviewData', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not request tasks without selected staff', () => {
    const client = createTestQueryClient();
    renderHook(() => useTaskOverviewData(['tasks'], null), {
      wrapper: createQueryClientWrapper(client),
    });

    expect(getAssignedTasks).not.toHaveBeenCalled();
  });

  it('loads tasks for the selected staff member under the page-owned query key', async () => {
    const task = makeTask();
    vi.mocked(getAssignedTasks).mockResolvedValue([task]);
    const client = createTestQueryClient();
    renderHook(() => useTaskOverviewData(['tasks'], 'staff-1'), {
      wrapper: createQueryClientWrapper(client),
    });

    await waitFor(() => expect(client.getQueryData(['tasks', 'overview', 'staff-1'])).toEqual([task]));

    expect(getAssignedTasks).toHaveBeenCalledWith(
      'staff-1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('owns the overview error message', async () => {
    vi.mocked(getAssignedTasks).mockRejectedValue(new Error('offline'));
    const client = createTestQueryClient();
    const { result } = renderHook(() => useTaskOverviewData(['tasks'], 'staff-1'), {
      wrapper: createQueryClientWrapper(client),
    });

    await waitFor(() => expect(result.current.error).toBe('Unable to load task overview.'));
    expect(result.current.tasks).toEqual([]);
  });
});
