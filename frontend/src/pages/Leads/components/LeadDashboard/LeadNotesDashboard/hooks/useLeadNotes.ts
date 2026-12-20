import { useQuery, useQueryClient } from '@tanstack/react-query';

import { deleteLeadNote, getLeadNotes, setLeadNote } from '../api/leadNotes.api';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';

/**
 * Builds the query key for a lead's follow-up notes list.
 * @param queryKey - Page query namespace.
 * @param leadId - Selected lead ID, or null when no lead is selected.
 * @example leadNotesQueryKey(['leads'], 'lead-1') // ['leads', 'lead-1', 'notes']
 */
const leadNotesQueryKey = (queryKey: readonly unknown[], leadId: Lead['id'] | null) => [
  ...queryKey,
  leadId,
  'notes',
] as const;

/**
 * Loads and reconciles the follow-up notes for the selected lead.
 * @param leadId - Currently selected lead ID, or null when no row is selected.
 * @param queryKey - Page-owned leads query namespace.
 * @example useLeadNotes(selectedLeadId, ['leads'])
 */
export default function useLeadNotes(leadId: Lead['id'] | null, queryKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: leadNotesQueryKey(queryKey, leadId),
    queryFn: ({ signal }) => {
      if (!leadId) throw new Error('A selected lead is required to load follow-up notes');
      return getLeadNotes(leadId, { signal });
    },
    enabled: leadId !== null,
  });

  /** Saves text for the selected lead and reconciles the returned note. */
  const saveNote = async (details: LeadNote['details'], noteId?: LeadNote['id']) => {
    if (!leadId) throw new Error('A selected lead is required to save a follow-up note');

    const saved = await setLeadNote(leadId, details, noteId);
    queryClient.setQueryData<LeadNote[]>(leadNotesQueryKey(queryKey, saved.leadId), current => {
      if (!noteId) return [saved, ...(current ?? [])];

      return current?.map(candidate => candidate.id === saved.id ? saved : candidate) ?? [saved];
    });
  };

  /** Deletes the supplied note and removes it from its lead's cached list. */
  const removeNote = async (note: LeadNote) => {
    await deleteLeadNote(note.leadId, note.id);
    queryClient.setQueryData<LeadNote[]>(leadNotesQueryKey(queryKey, note.leadId), current =>
      current?.filter(candidate => candidate.id !== note.id) ?? [],
    );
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
