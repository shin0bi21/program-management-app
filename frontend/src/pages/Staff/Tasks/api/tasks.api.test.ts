// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';

import {
  deleteTask,
  getAssignedTasks,
  getTaskReferenceData,
  setTask,
  setTaskStatus,
} from './tasks.api';
import type { SetTaskInput } from '../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

vi.mock('../../../../http/client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const input: SetTaskInput = {
  title: 'Prepare workshop',
  details: null,
  category: 'planning_prep',
  programId: 'program-1',
  startDate: '2026-08-10',
  dueDate: '2026-08-12',
  staffId: 'staff-1',
};

describe('tasks API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads open tasks for the overview', () => {
    const url = '/tasks?staffId=staff-1';
    const controller = new AbortController();

    getAssignedTasks('staff-1', { signal: controller.signal });

    expect(apiClient.get).toHaveBeenCalledWith(
      url,
      { signal: controller.signal },
    );
  });

  it('loads all task reference data in one request', () => {
    const controller = new AbortController();
    getTaskReferenceData({ signal: controller.signal });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/tasks/reference-data',
      { signal: controller.signal },
    );
  });

  it('creates with POST and updates or moves with PATCH', () => {
    const placement = {
      startDate: '2026-08-11', dueDate: '2026-08-13', staffId: 'staff-2',
    };

    setTask(input);
    setTask(input, 'task-1');
    setTask(placement, 'task-1');

    expect(apiClient.post).toHaveBeenCalledWith('/tasks', input);
    expect(apiClient.patch).toHaveBeenNthCalledWith(1, '/tasks/task-1', input);
    expect(apiClient.patch).toHaveBeenNthCalledWith(2, '/tasks/task-1', placement);
  });

  it('sends narrow lifecycle and delete commands', () => {
    setTaskStatus('task-1', 'closed');
    deleteTask('task-1');

    expect(apiClient.patch).toHaveBeenCalledWith('/tasks/task-1/status', { status: 'closed' });
    expect(apiClient.delete).toHaveBeenCalledWith('/tasks/task-1');
  });
});
