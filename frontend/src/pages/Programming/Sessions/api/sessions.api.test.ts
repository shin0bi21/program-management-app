import type { SetSessionNoteInput } from '../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import {
  deleteSession,
  getSessionReferenceData,
  getSessionRoster,
  setSession,
  setSessionAttendance,
  setSessionNote,
  setSessionPlacement,
} from './sessions.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('sessions API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads scheduling references and rosters with cancellation', () => {
    const options = { signal: new AbortController().signal };

    getSessionReferenceData(options);
    getSessionRoster('session-1', options);

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/sessions/reference-data', options);
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/sessions/session-1/roster', options);
  });

  it('sends session saves, attendance saves, and deletes to the sessions endpoints', () => {
    const date = '2027-01-12';
    const fields = { sessionType: 'Regular', title: 'Workshop', date, startTime: '13:00', endTime: '15:00' } as const;
    const create = { programId: 'program-1', ...fields };
    const move = { date };

    setSession(create);
    setSession(fields, 'session-1');
    setSessionPlacement('session-1', move);
    setSessionAttendance('session-1', []);
    deleteSession('session-1');

    expect(apiClient.post).toHaveBeenCalledWith('/sessions', create);
    expect(apiClient.put).toHaveBeenCalledWith('/sessions/session-1', fields);
    expect(apiClient.patch).toHaveBeenCalledWith('/sessions/session-1/placement', move);
    expect(apiClient.put).toHaveBeenCalledWith('/sessions/session-1/attendance', { records: [] });
    expect(apiClient.delete).toHaveBeenCalledWith('/sessions/session-1');
  });

  it('creates session notes with POST and replaces saved notes with PUT', () => {
    const note: SetSessionNoteInput = { category: 'general', details: 'Shared goals.', youthIds: ['youth-1'] };

    setSessionNote('session-1', note);
    setSessionNote('session-1', note, 'note-1');

    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith('/sessions/session-1/notes', note);
    expect(apiClient.put).toHaveBeenCalledExactlyOnceWith('/sessions/session-1/notes/note-1', note);
  });
});
