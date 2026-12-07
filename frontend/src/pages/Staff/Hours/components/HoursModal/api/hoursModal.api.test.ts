// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { getHoursSessions } from './hoursModal.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursModal API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests session options with the canonical date field and request options', () => {
    const signal = new AbortController().signal;
    getHoursSessions('staff-1', '2026-08-19', { signal });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/hours/sessions?staffId=staff-1&date=2026-08-19',
      { signal },
    );
  });
});
