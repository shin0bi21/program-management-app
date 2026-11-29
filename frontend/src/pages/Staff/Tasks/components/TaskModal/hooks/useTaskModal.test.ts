import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import useTaskModal from './useTaskModal';
import { getDate } from '../../../../../../common/utils/date';

describe('useTaskModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([undefined, '2026-08-10'])('defaults missing dates from the supplied start date %s or today', startDate => {
    const date = startDate ?? getDate();
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'add', context: { startDate } }, onSave: vi.fn().mockResolvedValue(undefined),
    }));

    expect(result.current.draft).toMatchObject({ startDate: date, dueDate: date });
  });

  it('initializes and submits a new task before entering success state', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({
      target: {
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-14',
          staffId: 'staff-1',
        },
      },
      onSave,
    }));

    act(() => {
      result.current.setValue('title', '  Prepare workshop  ');
      result.current.setValue('details', '  Draft materials  ');
      result.current.setValue('category', 'outreach');
      result.current.setValue('programId', 'program-1');
    });
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      title: 'Prepare workshop',
      details: 'Draft materials',
      category: 'outreach',
      programId: 'program-1',
      startDate: '2026-08-10',
      dueDate: '2026-08-14',
      staffId: 'staff-1',
    });
    expect(result.current.status).toBe('success');
    expect(result.current.statusMessage).toBe('Task created.');
    expect(result.current.submissionComplete).toBe(true);
  });

  it('initializes an existing task and submits its normalized fields', async () => {
    const task = makeTask({
      id: 'task-1',
      title: 'Existing task',
      startDate: '2026-08-10',
      dueDate: '2026-08-14',
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({
      target: { mode: 'edit', task },
      onSave,
    }));

    expect(result.current.draft.title).toBe('Existing task');
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Existing task',
      staffId: task.staffId,
    }));
  });

  it('moves the due date with a newly selected start date', () => {
    const { result } = renderHook(() => useTaskModal({
      target: {
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-14',
          staffId: 'staff-1',
        },
      },
      onSave: vi.fn().mockResolvedValue(undefined),
    }));

    act(() => result.current.updateStartDate('2026-09-20'));

    expect(result.current.draft.startDate).toBe('2026-09-20');
    expect(result.current.draft.dueDate).toBe('2026-09-20');
  });

  it('requires an explicit category before creating a task', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTaskModal({
      target: {
        mode: 'add',
        context: { startDate: '2026-08-10', dueDate: '2026-08-10', staffId: 'staff-1' },
      },
      onSave,
    }));

    act(() => result.current.setValue('title', 'Prepare workshop'));
    await act(() => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.status).toBe('error');
    expect(result.current.statusMessage).toBe('Select a category.');
  });

  it('keeps the modal open and presents a submission error', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(null).mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useTaskModal({
      target: {
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-10',
          staffId: 'staff-1',
        },
      },
      onSave,
    }));

    act(() => {
      result.current.setValue('title', 'Prepare workshop');
      result.current.setValue('category', 'outreach');
    });

    await act(() => result.current.submit());
    await waitFor(() => expect(result.current.status).toBe('error'));

    expect(result.current.statusMessage).toBe('Unable to create task');

    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('success');
  });

  it('ignores a repeated submission while the current request is pending', async () => {
    let resolveSave: () => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>(resolve => { resolveSave = resolve; }));
    const { result } = renderHook(() => useTaskModal({
      target: {
        mode: 'add',
        context: {
          startDate: '2026-08-10',
          dueDate: '2026-08-10',
          staffId: 'staff-1',
        },
      },
      onSave,
    }));

    act(() => {
      result.current.setValue('title', 'Prepare workshop');
      result.current.setValue('category', 'outreach');
    });
    await act(async () => {
      void result.current.submit();
      void result.current.submit();
    });

    expect(onSave).toHaveBeenCalledOnce();
    expect(result.current.status).toBe('submitting');

    await act(async () => resolveSave());
    expect(result.current.status).toBe('success');
  });
});
