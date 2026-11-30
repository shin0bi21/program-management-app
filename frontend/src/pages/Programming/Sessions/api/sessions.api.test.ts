// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import {
  deleteSession,
  getSessionReferenceData,
  getSessionRoster,
  setSession,
  setSessionAttendance,
} from './sessions.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('sessions API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads scheduling references and rosters with cancellation', async () => {
    const options = { signal: new AbortController().signal };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ programs: [], sessionTypes: [] });

    await getSessionReferenceData(options);
    getSessionRoster('session-1', options);

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/sessions/reference-data', options);
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/sessions/session-1/roster', options);
  });

  it('sends session saves, attendance saves, and deletes to the sessions endpoints', () => {
    const date = '2027-01-12';
    const fields = { sessionType: 'Regular', title: 'Workshop', date, startTime: '13:00', endTime: '15:00' } as const;
    const create = { programId: 'program-1', ...fields };
    const edit = { id: 'session-1', ...fields };
    const move = { id: 'session-1', date };

    setSession(create);
    setSession(edit);
    setSession(move);
    setSessionAttendance('session-1', []);
    deleteSession('session-1');

    expect(apiClient.post).toHaveBeenNthCalledWith(1, '/sessions', create);
    expect(apiClient.post).toHaveBeenNthCalledWith(2, '/sessions', edit);
    expect(apiClient.post).toHaveBeenNthCalledWith(3, '/sessions', move);
    expect(apiClient.put).toHaveBeenCalledWith('/sessions/session-1/attendance', { records: [] });
    expect(apiClient.delete).toHaveBeenCalledWith('/sessions/session-1');
  });
});
