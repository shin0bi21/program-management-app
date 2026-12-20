import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useStaffReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getTaskReferenceData } from '../../api/tasks.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import useTaskReferenceData from './useTaskReferenceData';

vi.mock('../../api/tasks.api', () => ({ getTaskReferenceData: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useCycleReferences: vi.fn(),
  useProgramReferences: vi.fn(),
  useStaffReferences: vi.fn(),
}));

describe('useTaskReferenceData', () => {
  it('uses the Tasks staff scope and requests task options', async () => {
    vi.mocked(getTaskReferenceData).mockResolvedValue({ categories: [], statuses: [], schedules: [] });
    const client = createTestQueryClient();

    renderHook(() => useTaskReferenceData(), {
      wrapper: createQueryClientWrapper(client),
    });

    expect(useStaffReferences).toHaveBeenCalledWith('tasks');
    await waitFor(() => expect(getTaskReferenceData).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) }));
  });
});
