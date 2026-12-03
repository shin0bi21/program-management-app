import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { Lead, LeadNote } from '../../../../types';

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
 * Creates a follow-up note for a saved lead and returns the saved note.
 * @param leadId - Saved lead ID receiving the note.
 * @param details - Trimmed follow-up note text.
 * @example createLeadNote('lead-1', 'Called guardian.')
 */
export function createLeadNote(leadId: Lead['id'], details: LeadNote['details']): Promise<LeadNote> {
  return apiClient.post<LeadNote>(`/leads/${leadId}/notes`, { details });
}

/**
 * Updates an existing follow-up note and returns the saved note.
 * @param leadId - Saved lead ID owning the note.
 * @param noteId - Saved note ID to update.
 * @param details - Replacement follow-up note text.
 * @example updateLeadNote('lead-1', 'note-1', 'Left voicemail.')
 */
export function updateLeadNote(
  leadId: Lead['id'],
  noteId: LeadNote['id'],
  details: LeadNote['details'],
): Promise<LeadNote> {
  return apiClient.put<LeadNote>(`/leads/${leadId}/notes/${noteId}`, { details });
}

/**
 * Deletes a follow-up note from a saved lead.
 * @param leadId - Saved lead ID owning the note.
 * @param noteId - Saved note ID to delete.
 * @example deleteLeadNote('lead-1', 'note-1')
 */
export function deleteLeadNote(leadId: Lead['id'], noteId: LeadNote['id']): Promise<Pick<LeadNote, 'id'>> {
  return apiClient.delete<Pick<LeadNote, 'id'>>(`/leads/${leadId}/notes/${noteId}`);
}
