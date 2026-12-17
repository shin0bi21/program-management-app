import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getHoursSessions } from '../api/hoursModal.api';
import useHoursModal, { type UseHoursModalOptions } from './useHoursModal';
import { getDate } from '../../../../../../common/utils/date';

vi.mock('../api/hoursModal.api', () => ({ getHoursSessions: vi.fn() }));

const staffId = '00000000-0000-4000-8000-000000000001';
const programId = '00000000-0000-4000-8000-000000000002';
const nextProgramId = '00000000-0000-4000-8000-000000000003';
const addContext = { staffId, date: '2026-08-19' };

describe('useHoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHoursSessions).mockResolvedValue([]);
  });

  it('defaults the work date to today when no date is supplied', () => {
    const date = getDate();
    const { result } = renderWorkflow({ target: { mode: 'add', context: { staffId } } });

    expect(result.current.draft.date).toBe(date);
  });

  it('sends only the changed fields when editing an entry', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const item = makeHoursItem({ staffId, programId });
    const { result } = renderWorkflow({ target: { mode: 'edit', item }, onSave });

    await act(() => result.current.selectProgramId(nextProgramId));
    await act(() => result.current.selectCategory('planning_prep'));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({
      programId: nextProgramId,
      category: 'planning_prep',
    }));
  });

  it('loads sessions by staff and date and moves the entry to the chosen session date', async () => {
    vi.mocked(getHoursSessions).mockResolvedValue([{
      id: 'session-1',
      title: 'Leadership',
      date: '2026-08-20',
    }]);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'session' } } });

    await waitFor(() => expect(result.current.sessions).toHaveLength(1));
    expect(getHoursSessions).toHaveBeenCalledWith(staffId, addContext.date, { signal: expect.any(AbortSignal) });
    act(() => result.current.selectSessionId('session-1'));
    expect(result.current.draft).toMatchObject({ sessionId: 'session-1', date: '2026-08-20' });

    act(() => result.current.selectStaffId('staff-2'));
    expect(result.current.draft).toMatchObject({ staffId: 'staff-2', sessionId: '' });
  });

  it('shows the shared validation error on the program field', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'regular' } }, onSave });

    await act(() => result.current.submit());
    expect(result.current.errors.programId?.message).toBe('Select a program');
    expect(onSave).not.toHaveBeenCalled();
  });
});

/**
 * Mounts an Hours draft with an isolated session-query cache.
 * @param overrides - Target and save callback. Defaults to adding for the fixture staff member on 2026-08-19.
 * @example renderWorkflow({ target: { mode: 'edit', item } })
 */
function renderWorkflow(overrides: Partial<UseHoursModalOptions> = {}) {
  const options: UseHoursModalOptions = {
    target: { mode: 'add', context: addContext },
    onSave: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const queryClient = createTestQueryClient();
  return renderHook(() => useHoursModal(options), {
    wrapper: createQueryClientWrapper(queryClient),
  });
}
