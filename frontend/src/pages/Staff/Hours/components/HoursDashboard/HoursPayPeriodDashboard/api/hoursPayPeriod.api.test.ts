// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../../http/client';
import { getHoursPayPeriodData } from './hoursPayPeriod.api';

vi.mock('../../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursPayPeriod API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests the current pay-period summary with cancellation', () => {
    const signal = new AbortController().signal;

    getHoursPayPeriodData('staff-1', { signal });

    expect(apiClient.get).toHaveBeenCalledWith('/hours/pay-period?staffId=staff-1', { signal });
  });
});
