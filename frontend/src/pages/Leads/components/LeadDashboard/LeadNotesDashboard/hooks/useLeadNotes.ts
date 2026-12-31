import { useQuery, useQueryClient } from '@tanstack/react-query';

import { deleteLeadNote, getLeadNotes, setLeadNote } from '../api/leadNotes.api';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';

/**
 * Loads the selected lead's follow-up notes and reloads them after a save or delete.
 * @param leadId - Currently selected lead ID, or null when no row is selected.
 * @example useLeadNotes(selectedLeadId)
 */
export default function useLeadNotes(leadId: Lead['id'] | null) {
  const queryClient = useQueryClient();
  const queryKey = ['lead-notes', leadId];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => {
      if (!leadId) throw new Error('A selected lead is required to load follow-up notes');
      return getLeadNotes(leadId, { signal });
    },
    enabled: leadId !== null,
  });

  /** Saves text for the selected lead, then reloads its notes. */
  const saveNote = async (details: LeadNote['details'], noteId?: LeadNote['id']) => {
    if (!leadId) throw new Error('A selected lead is required to save a follow-up note');

    await setLeadNote(leadId, details, noteId);
    await queryClient.invalidateQueries({ queryKey });
  };

  /** Deletes the supplied note, then reloads the lead's notes. */
  const removeNote = async (note: LeadNote) => {
    await deleteLeadNote(note.leadId, note.id);
    await queryClient.invalidateQueries({ queryKey });
  };

  return {
    notes: query.data ?? [],
    loading: query.isLoading,
    error: query.error,
    retry: query.refetch,
    saveNote,
    removeNote,
  };
}
