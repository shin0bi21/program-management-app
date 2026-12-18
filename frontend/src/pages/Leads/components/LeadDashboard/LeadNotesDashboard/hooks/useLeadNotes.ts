import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteLeadNote, getLeadNotes, setLeadNote } from '../api/leadNotes.api';
import type { ConfirmAction } from '../../../../../../common/components/ConfirmModal/types';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../../backend/src/features/outreach/leads/contracts/leadNote.schemas';

type LeadNoteModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; note: LeadNote };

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
 * Loads follow-up notes for the selected lead and coordinates note modal writes and deletions.
 * @param lead - Currently selected lead, or null when no row is selected.
 * @param queryKey - Page-owned leads query namespace.
 * @example useLeadNotes(selectedLead, ['leads'])
 */
export default function useLeadNotes(lead: Lead | null, queryKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  const [selectedNote, setSelectedNote] = useState<LeadNote | null>(null);
  const [noteModalTarget, setNoteModalTarget] = useState<LeadNoteModalTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const leadId = lead?.id ?? null;

  const query = useQuery({
    queryKey: leadNotesQueryKey(queryKey, leadId),
    queryFn: ({ signal }) => {
      if (!leadId) throw new Error('A selected lead is required to load follow-up notes');
      return getLeadNotes(leadId, { signal });
    },
    enabled: leadId !== null,
  });

  useEffect(() => {
    setSelectedNote(null);
    setNoteModalTarget(null);
    setConfirmAction(null);
  }, [leadId]);

  const openDetails = useCallback((note: LeadNote) => setSelectedNote(note), []);
  const closeDetails = useCallback(() => setSelectedNote(null), []);
  const openCreate = useCallback(() => {
    if (!lead) throw new Error('A selected lead is required to add a follow-up note');
    setSelectedNote(null);
    setNoteModalTarget({ mode: 'add' });
  }, [lead]);
  const openEditor = useCallback((note: LeadNote) => {
    setSelectedNote(null);
    setNoteModalTarget({ mode: 'edit', note });
  }, []);
  const closeNoteModal = useCallback(() => setNoteModalTarget(null), []);

  const saveNote = useCallback(async (details: LeadNote['details']) => {
    if (!leadId || !noteModalTarget) return;

    if (noteModalTarget.mode === 'edit') {
      const saved = await setLeadNote(leadId, details, noteModalTarget.note.id);
      queryClient.setQueryData<LeadNote[]>(leadNotesQueryKey(queryKey, saved.leadId), current =>
        current?.map(candidate => candidate.id === saved.id ? saved : candidate) ?? [saved],
      );
      return;
    }

    const created = await setLeadNote(leadId, details);
    queryClient.setQueryData<LeadNote[]>(leadNotesQueryKey(queryKey, created.leadId), current => [
      created,
      ...(current ?? []),
    ]);
  }, [leadId, noteModalTarget, queryClient, queryKey]);

  const requestDelete = useCallback((note: LeadNote) => setConfirmAction({
    title: 'Delete Follow-up Note',
    message: 'Delete this follow-up note? This cannot be undone.',
    action: 'delete',
    onConfirm: async () => {
      await deleteLeadNote(note.leadId, note.id);
      queryClient.setQueryData<LeadNote[]>(leadNotesQueryKey(queryKey, note.leadId), current =>
        current?.filter(candidate => candidate.id !== note.id) ?? [],
      );
    },
  }), [queryClient, queryKey]);

  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  return {
    notes: query.data ?? [],
    loading: query.isLoading,
    error: query.error,
    retry: query.refetch,
    selectedNote,
    noteModalTarget,
    confirmAction,
    openDetails,
    closeDetails,
    openCreate,
    openEditor,
    closeNoteModal,
    saveNote,
    requestDelete,
    closeConfirmation,
  };
}
