// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../../http/client';
import { getHoursCycleSummaryData } from './hoursCycleSummary.api';

vi.mock('../../../../../../../http/client', () => ({
  apiClient: { get: vi.fn() },
}));

describe('hoursCycleSummary API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests one staff member cycle summary with cancellation', () => {
    const signal = new AbortController().signal;

    getHoursCycleSummaryData('staff-1', 'cycle-1', { signal });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/hours/cycle-summary?staffId=staff-1&cycleId=cycle-1',
      { signal },
    );
  });
});
