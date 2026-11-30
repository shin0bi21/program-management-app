// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import {
  deleteHours,
  getHoursReferenceData,
  setHours,
} from './hours.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

describe('hours API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads backend-owned reference data', () => {
    const controller = new AbortController();
    getHoursReferenceData({ signal: controller.signal });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/hours/reference-data',
      { signal: controller.signal },
    );
  });

  it('creates with POST and uses the same PATCH endpoint for edits and moves', () => {
    const input = {
      type: 'task' as const,
      staffId: 'staff-1',
      date: '2026-08-19',
      taskId: 'task-1',
      hours: 2,
      note: '',
    };

    setHours(input, undefined, true);
    setHours(input, 'entry-1');
    setHours({ date: '2026-08-20' }, 'entry-1');
    deleteHours('entry-1');

    expect(apiClient.delete).toHaveBeenCalledWith('/hours/entry-1');
    expect(apiClient.post).toHaveBeenCalledWith('/hours', { ...input, completeTask: true });
    expect(apiClient.patch).toHaveBeenNthCalledWith(1, '/hours/entry-1', input);
    expect(apiClient.patch).toHaveBeenNthCalledWith(2, '/hours/entry-1', {
      date: '2026-08-20',
    });
  });
});
