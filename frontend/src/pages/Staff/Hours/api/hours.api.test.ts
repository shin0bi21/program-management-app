// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import {
  deleteHours,
  getHoursReferenceData,
  setHours,
  setHoursPlacement,
} from './hours.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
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

  it('creates with POST, replaces with PUT, and moves with PATCH placement', () => {
    const input = {
      staffId: 'staff-1',
      programId: 'program-1',
      date: '2026-08-19',
      category: 'meeting' as const,
      hours: 2,
      note: 'Planning',
    };

    setHours(input);
    setHours({ ...input, hours: 3 }, 'entry-1');
    setHoursPlacement('entry-1', { date: '2026-08-20' });
    deleteHours('entry-1');

    expect(apiClient.delete).toHaveBeenCalledWith('/hours/entry-1');
    expect(apiClient.post).toHaveBeenCalledWith('/hours', input);
    expect(apiClient.put).toHaveBeenCalledWith('/hours/entry-1', { ...input, hours: 3 });
    expect(apiClient.patch).toHaveBeenCalledWith('/hours/entry-1/placement', {
      date: '2026-08-20',
    });
  });
});
