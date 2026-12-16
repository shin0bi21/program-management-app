import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getHoursSessions } from '../api/hoursModal.api';
import useHoursModal, { type UseHoursModalOptions } from './useHoursModal';
import { getDate } from '../../../../../../common/utils/date';

vi.mock('../api/hoursModal.api', () => ({ getHoursSessions: vi.fn() }));

const addContext = { staffId: 'staff-1', date: '2026-08-19' };

describe('useHoursModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHoursSessions).mockResolvedValue([]);
  });

  it('defaults the work date to today when no date is supplied', () => {
    const date = getDate();
    const { result } = renderWorkflow({ target: { mode: 'add', context: { staffId: 'staff-1' } } });

    expect(result.current.draft.date).toBe(date);
  });

  it('sends only the changed fields, with a trimmed note, when editing an entry', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const item = makeHoursItem({ note: '  Team meeting  ', hours: 1 });
    const { result } = renderWorkflow({ target: { mode: 'edit', item }, onSave });

    await act(() => result.current.selectProgramId('program-2'));
    await act(() => result.current.selectCategory('planning_prep'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      programId: 'program-2',
      category: 'planning_prep',
      note: 'Team meeting',
    });
  });

  it('loads sessions by staff and date and moves the entry to the chosen session date', async () => {
    vi.mocked(getHoursSessions).mockResolvedValue([{
      id: 'session-1',
      title: 'Leadership',
      date: '2026-08-20',
    }]);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'session' } } });

    await waitFor(() => expect(result.current.sessionOptions).toHaveLength(1));
    expect(getHoursSessions).toHaveBeenCalledWith('staff-1', '2026-08-19', { signal: expect.any(AbortSignal) });
    act(() => result.current.selectSessionId('session-1'));
    expect(result.current.draft).toMatchObject({ sessionId: 'session-1', date: '2026-08-20' });

    act(() => result.current.selectStaffId('staff-2'));
    expect(result.current.draft).toMatchObject({ staffId: 'staff-2', sessionId: '' });
  });

  it('names the first missing or invalid field before saving', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'regular' } }, onSave });

    await act(() => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Select a program.');

    await act(() => result.current.selectProgramId('program-1'));
    await act(() => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Select a category.');

    await act(() => result.current.selectCategory('meeting'));
    await act(() => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Hours must be between 0.25 and 24.');
    expect(onSave).not.toHaveBeenCalled();
  });
});

/**
 * Mounts an Hours draft with an isolated session-query cache.
 * @param overrides - Target and save callback; defaults to adding for staff-1 on 2026-08-19.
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
