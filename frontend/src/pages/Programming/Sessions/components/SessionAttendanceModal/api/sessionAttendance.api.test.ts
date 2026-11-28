// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getAttendanceYouth, setSessionAttendance } from './sessionAttendance.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn(), put: vi.fn() },
}));

describe('sessionAttendance API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads attendance youth with cancellation and saves attendance records', () => {
    const signal = new AbortController().signal;

    getAttendanceYouth({ signal });
    setSessionAttendance('session-1', []);

    expect(apiClient.get).toHaveBeenCalledWith('/youth', { signal });
    expect(apiClient.put).toHaveBeenCalledWith('/sessions/session-1/attendance', { records: [] });
  });
});
