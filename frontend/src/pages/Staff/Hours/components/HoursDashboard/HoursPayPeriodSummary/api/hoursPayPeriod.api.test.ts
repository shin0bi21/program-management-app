// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../../http/client';
import { getHoursPayPeriodData } from './hoursPayPeriod.api';

vi.mock('../../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursPayPeriod API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests current and dated pay-period summaries with cancellation', () => {
    const signal = new AbortController().signal;

    getHoursPayPeriodData('staff-1', null, { signal });
    getHoursPayPeriodData('staff-1', '2026-08-19', { signal });

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/hours/pay-period?staffId=staff-1', { signal });
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/hours/pay-period?staffId=staff-1&date=2026-08-19', { signal });
  });
});
