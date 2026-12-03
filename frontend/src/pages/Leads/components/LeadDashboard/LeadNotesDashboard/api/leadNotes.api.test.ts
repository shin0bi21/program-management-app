// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../../../http/client';
import { createLeadNote, deleteLeadNote, getLeadNotes, updateLeadNote } from './leadNotes.api';

vi.mock('../../../../../../http/client', () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('leadNotes API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads Lead notes with optional cancellation', () => {
    const options = { signal: new AbortController().signal };

    getLeadNotes('lead-1');
    getLeadNotes('lead-2', options);

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/leads/lead-1/notes');
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/leads/lead-2/notes', options);
  });

  it('creates, updates, and deletes Lead notes', () => {
    createLeadNote('lead-1', 'Called guardian.');
    updateLeadNote('lead-1', 'note-1', 'Left voicemail.');
    deleteLeadNote('lead-1', 'note-1');

    expect(apiClient.post).toHaveBeenCalledWith('/leads/lead-1/notes', { details: 'Called guardian.' });
    expect(apiClient.put).toHaveBeenCalledWith('/leads/lead-1/notes/note-1', { details: 'Left voicemail.' });
    expect(apiClient.delete).toHaveBeenCalledWith('/leads/lead-1/notes/note-1');
  });
});
