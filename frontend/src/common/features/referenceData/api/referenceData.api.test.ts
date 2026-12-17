// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../../http/client';
import { getCycleReferences, getProgramReferences, getSchoolReferences, getStaffReferences, getYouthReferences } from './referenceData.api';

vi.mock('../../../../http/client', () => ({ apiClient: { get: vi.fn() } }));

describe('reference data API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads shared cycle, school, and youth projections with cancellation', async () => {
    const options = { signal: new AbortController().signal };
    const cycles = [{ id: 'cycle-1', title: 'Fall', startsOn: '2026-09-01', endsOn: '2026-12-31', status: 'active' }];
    const youth = [{ id: 'youth-1', firstName: 'Avery', lastName: 'Lee' }];
    vi.mocked(apiClient.get).mockResolvedValueOnce(cycles).mockResolvedValueOnce([]).mockResolvedValueOnce(youth);

    expect(await getCycleReferences(options)).toEqual(cycles);
    expect(await getSchoolReferences(options)).toEqual([]);
    expect(await getYouthReferences(options)).toEqual(youth);
    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/reference-data/cycles', options);
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/reference-data/schools', options);
    expect(apiClient.get).toHaveBeenNthCalledWith(3, '/reference-data/youth', options);
  });

  it('serializes assigned program scope without changing the default scope', () => {
    const options = { signal: new AbortController().signal };
    getProgramReferences();
    getProgramReferences({ assignedOnly: false }, options);
    getProgramReferences({ assignedOnly: true }, options);

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/reference-data/programs', undefined);
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/reference-data/programs', options);
    expect(apiClient.get).toHaveBeenNthCalledWith(3, '/reference-data/programs?assignedOnly=true', options);
  });

  it.each(['tasks', 'hours'] as const)('sends the required %s staff capability scope', feature => {
    const options = { signal: new AbortController().signal };
    getStaffReferences(feature, options);

    expect(apiClient.get).toHaveBeenCalledWith(`/reference-data/staff?feature=${feature}`, options);
  });
});
