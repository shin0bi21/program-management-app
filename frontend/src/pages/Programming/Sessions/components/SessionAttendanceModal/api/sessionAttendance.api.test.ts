// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getAttendanceYouth } from './sessionAttendance.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('sessionAttendance API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads attendance youth with cancellation', () => {
    const signal = new AbortController().signal;

    getAttendanceYouth({ signal });

    expect(apiClient.get).toHaveBeenCalledWith('/youth', { signal });
  });
});
