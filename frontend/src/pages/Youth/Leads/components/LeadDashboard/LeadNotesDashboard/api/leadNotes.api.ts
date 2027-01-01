import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { Lead } from '../../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';

/**
 * Loads follow-up notes recorded for a saved lead.
 * @param leadId - Saved lead ID whose notes are requested.
 * @param opts - Request cancellation options.
 * @example getLeadNotes('lead-1', { signal })
 */
export function getLeadNotes(leadId: Lead['id'], opts?: RequestOptions): Promise<LeadNote[]> {
  return opts
    ? apiClient.get<LeadNote[]>(`/leads/${leadId}/notes`, opts)
    : apiClient.get<LeadNote[]>(`/leads/${leadId}/notes`);
}

/**
 * Creates or replaces a follow-up note for a saved lead and returns the saved note.
 * @param leadId - Saved lead ID owning the note.
 * @param details - Trimmed follow-up note text.
 * @param noteId - Existing note ID; omit to create.
 * @example setLeadNote('lead-1', 'Left voicemail.', 'note-1')
 */
export function setLeadNote(
  leadId: Lead['id'],
  details: LeadNote['details'],
  noteId?: LeadNote['id'],
): Promise<LeadNote> {
  return noteId
    ? apiClient.put<LeadNote>(`/leads/${leadId}/notes/${noteId}`, { details })
    : apiClient.post<LeadNote>(`/leads/${leadId}/notes`, { details });
}

/**
 * Deletes a follow-up note from a saved lead.
 * @param leadId - Saved lead ID owning the note.
 * @param noteId - Saved note ID to delete.
 * @example deleteLeadNote('lead-1', 'note-1')
 */
export function deleteLeadNote(leadId: Lead['id'], noteId: LeadNote['id']): Promise<void> {
  return apiClient.delete<void>(`/leads/${leadId}/notes/${noteId}`);
}
