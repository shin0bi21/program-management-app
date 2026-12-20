import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getHoursSessions } from '../api/hoursModal.api';
import useHoursModal from './useHoursModal';
import { getDate } from '../../../../../../common/utils/date';

vi.mock('../api/hoursModal.api', () => ({ getHoursSessions: vi.fn() }));

const staffId = '00000000-0000-4000-8000-000000000001';
const addContext = { staffId, date: '2026-08-19' };

describe('useHoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHoursSessions).mockResolvedValue([]);
  });

  it('defaults the work date to today when no date is supplied', () => {
    const date = getDate();
    const { result } = renderWorkflow({ context: { staffId } });

    expect(result.current.draft.date).toBe(date);
  });

  it('loads sessions by staff and date and clears the choice when staff changes', async () => {
    vi.mocked(getHoursSessions).mockResolvedValue([{
      id: 'session-1',
      title: 'Leadership',
      date: addContext.date,
    }]);
    const { result } = renderWorkflow({ context: { ...addContext, type: 'session' } });

    await waitFor(() => expect(result.current.sessions).toHaveLength(1));
    expect(getHoursSessions).toHaveBeenCalledWith(staffId, addContext.date, { signal: expect.any(AbortSignal) });
    act(() => result.current.selectSessionId('session-1'));
    act(() => result.current.selectStaffId(staffId));
    expect(result.current.draft).toMatchObject({ sessionId: 'session-1', date: addContext.date });

    act(() => result.current.selectStaffId('staff-2'));
    expect(result.current.draft).toMatchObject({ staffId: 'staff-2', sessionId: '' });
  });

  it('shows the shared validation error on the program field', async () => {
    const onSave = vi.fn<Parameters<ReturnType<typeof useHoursModal>['handleSubmit']>[0]>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ context: { ...addContext, type: 'regular' } });

    await act(() => result.current.handleSubmit(onSave)());
    expect(result.current.errors.programId?.message).toBe('Select a program');
    expect(onSave).not.toHaveBeenCalled();
  });
});

/**
 * Mounts an Hours draft with an isolated session-query cache.
 * @param overrides - Entry or calendar context.
 * @example renderWorkflow({ item })
 */
function renderWorkflow(overrides: Parameters<typeof useHoursModal>[0] = {}) {
  const options = {
    context: addContext,
    ...overrides,
  };
  const queryClient = createTestQueryClient();
  return renderHook(() => useHoursModal(options), {
    wrapper: createQueryClientWrapper(queryClient),
  });
}
