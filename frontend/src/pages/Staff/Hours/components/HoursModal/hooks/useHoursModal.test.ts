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

  it('owns regular-time field transitions and reaches success after the command', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ onSave });

    act(() => {
      result.current.setValue('programId', 'program-1');
      result.current.setValue('category', 'meeting');
      result.current.setValue('hours', '2.5');
      result.current.setValue('note', '  Team planning  ');
    });
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      type: 'regular',
      staffId: 'staff-1',
      date: '2026-08-19',
      programId: 'program-1',
      category: 'meeting',
      hours: 2.5,
      note: 'Team planning',
    });
    expect(result.current.submitStatus).toBe('success');
  });

  it('sends only changed fields when editing an existing entry', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const item = makeHoursItem({ note: 'Stored note', hours: 1 });
    const { result } = renderWorkflow({ target: { mode: 'edit', item }, onSave });

    act(() => result.current.setValue('hours', '2'));
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ hours: 2 });
  });

  it('reloads sessions by staff and date before submitting the selected session', async () => {
    vi.mocked(getHoursSessions).mockResolvedValue([{
      id: 'session-1',
      title: 'Leadership',
      date: '2026-08-20',
    }]);
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'session' } }, onSave });

    await waitFor(() => expect(result.current.sessionOptions).toHaveLength(1));
    expect(getHoursSessions).toHaveBeenCalledWith('staff-1', '2026-08-19', { signal: expect.any(AbortSignal) });
    act(() => {
      result.current.selectSession('session-1');
      result.current.setValue('hours', '1');
      result.current.setValue('note', 'Led session');
    });
    await act(async () => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      type: 'session',
      staffId: 'staff-1',
      sessionId: 'session-1',
      hours: 1,
      note: 'Led session',
    });
  });

  it('rejects direct form submission when required command data is invalid', async () => {
    const onSave = vi.fn<UseHoursModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ target: { mode: 'add', context: { ...addContext, type: 'regular' } }, onSave });

    act(() => {
      result.current.setValue('hours', 'not-a-number');
      result.current.setValue('note', 'Prepared materials');
    });
    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.error).toBe('Select a program.');

    act(() => result.current.setValue('programId', 'program-1'));
    await act(async () => result.current.submit());

    expect(result.current.error).toBe('Select a category.');

    act(() => result.current.setValue('category', 'meeting'));
    await act(async () => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Hours must be between 0.25 and 24.');
  });
});

function renderWorkflow(overrides: Partial<UseHoursModalOptions> = {}) {
  const options: UseHoursModalOptions = {
    target: { mode: 'add', context: addContext },
    onSave: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const queryClient = createTestQueryClient();
  const hook = renderHook(() => useHoursModal(options), {
    wrapper: createQueryClientWrapper(queryClient),
  });
  return { ...hook, options };
}
