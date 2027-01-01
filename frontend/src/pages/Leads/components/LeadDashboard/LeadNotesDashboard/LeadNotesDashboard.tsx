import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';

import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import Dashboard from '../../../../../common/components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import NoteList from '../../../../../common/features/Notes/NoteList/NoteList';
import LeadNoteModal from '../../LeadNoteModal/LeadNoteModal';
import useLeadNotes from './hooks/useLeadNotes';

interface LeadNotesDashboardProps {
  lead: Lead | null;
}

/**
 * Counts the selected lead's notes, adds one, and opens the full list.
 * @param props - Selected lead, or null when no row is selected.
 * @example <LeadNotesDashboard lead={lead} />
 */
export default function LeadNotesDashboard({ lead }: LeadNotesDashboardProps) {
  const openModal = useOpenModal(lead?.id);
  const { notes, loading, error, retry, saveNote } = useLeadNotes(lead?.id ?? null);

  let emptyMessage: string | undefined;
  if (!lead) emptyMessage = 'Select a lead to view follow-up notes.';
  else if (!notes?.length) emptyMessage = 'No follow-up notes recorded.';

  return <Dashboard
    title="Follow-up Notes"
    loading={loading}
    loadingLabel="Loading follow-up notes…"
    error={{ message: 'Follow-up notes unavailable', cause: error, retry }}
    emptyMessage={emptyMessage}
    details={[{ label: 'Follow-up Notes', value: notes?.length }]}
    actions={[
      {
        label: 'View',
        ariaLabel: 'View follow-up notes',
        disabled: !notes?.length,
        onClick: () => { if (lead) openModal(LeadNotesModal, { leadId: lead.id }); },
      },
      {
        label: '+ Add',
        ariaLabel: 'Add follow-up note',
        disabled: !lead,
        onClick: () => openModal(LeadNoteModal, { onSave: details => saveNote(details) }),
      },
    ]}
  />;
}

interface LeadNotesModalProps {
  leadId: Lead['id'];
}

/** Opens the lead's full list of follow-up notes. */
function LeadNotesModal(data: LeadNotesModalProps) {
  return <Modal data={data} title="Follow-up Notes" content={LeadNoteList} />;
}

/** Lists the lead's current notes, so it updates after a save or delete. */
function LeadNoteList({ data: { leadId } }: ModalContentProps<LeadNotesModalProps, never>) {
  const openModal = useOpenModal();
  const { notes = [], saveNote, removeNote } = useLeadNotes(leadId);

  /** Opens confirmation for deleting the supplied follow-up note. */
  const requestDelete = (note: LeadNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Follow-up Note',
      message: 'Delete this follow-up note? This cannot be undone.',
      action: 'delete',
      onConfirm: () => removeNote(note),
    });
  };

  return <NoteList
    notes={notes}
    noteLabel="follow-up note"
    emptyMessage="No follow-up notes recorded."
    onEdit={note => openModal(LeadNoteModal, { note, onSave: details => saveNote(details, note.id) })}
    onDelete={requestDelete}
  />;
}
