// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../http/client';
import type { YouthProfile } from '../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { setYouth, setYouthContacts } from './youth.api';

vi.mock('../../../http/client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('youth API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates only contacts and returns the authoritative profile', async () => {
    const profile = { id: 'youth-1', dateOfBirth: null } as YouthProfile;
    const contacts = [{ phoneNumber: '4165550100', type: 'parent' as const }];
    vi.mocked(apiClient.put).mockResolvedValue(profile);

    expect(await setYouthContacts('youth-1', contacts)).toBe(profile);
    expect(apiClient.put).toHaveBeenCalledWith('/youth/youth-1/contacts', { contacts });
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it('creates profiles with POST and replaces saved profiles with PUT', () => {
    const input = { firstName: 'Maya', lastName: 'Lee', dateOfBirth: '2012-08-19', addresses: [], contacts: [] };
    setYouth(input);
    setYouth(input, 'youth-1');

    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith('/youth', input);
    expect(apiClient.put).toHaveBeenCalledExactlyOnceWith('/youth/youth-1', input);
  });
});
