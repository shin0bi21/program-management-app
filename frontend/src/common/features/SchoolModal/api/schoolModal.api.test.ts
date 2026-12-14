// @vitest-environment node
// Scope: verifies school adapter loading and mutation endpoints.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import { deleteSchool, setSchool } from './schoolModal.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { delete: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('schools API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps save and delete commands on their narrow endpoints', () => {
    setSchool({ name: 'Central High' });
    setSchool({ name: 'Central Collegiate' }, 'school-1');
    deleteSchool('school-1');

    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith('/schools', { name: 'Central High' });
    expect(apiClient.put).toHaveBeenCalledExactlyOnceWith('/schools/school-1', { name: 'Central Collegiate' });
    expect(apiClient.delete).toHaveBeenCalledExactlyOnceWith('/schools/school-1');
  });
});
