import type { ReactNode } from 'react';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/contracts/lead.schemas';
import type { LeadNote } from '../../../../../../../backend/src/features/outreach/leads/contracts/leadNote.schemas';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import NoteDetails from '../../../../../common/features/Notes/NoteDetails/NoteDetails';
import NoteCategoryLabel from '../../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteRow from '../../../../../common/features/Notes/NoteRow/NoteRow';
import LeadNoteModal from '../../LeadNoteModal/LeadNoteModal';
import useLeadNotes from './hooks/useLeadNotes';

interface LeadNotesDashboardProps {
  queryKey: readonly unknown[];
  lead: Lead | null;
  canWrite: boolean;
}

/**
 * Displays the selected lead's notes and opens the requested note action.
 * @param props - Page query prefix, selected lead, and note write permission.
 * @example <LeadNotesDashboard queryKey={['leads']} lead={lead} canWrite />
 */
export default function LeadNotesDashboard({
  queryKey,
  lead,
  canWrite,
}: LeadNotesDashboardProps) {
  const openModal = useOpenModal(lead?.id);
  const notes = useLeadNotes(lead?.id ?? null, queryKey);
  const title = lead && !notes.loading && !notes.error
    ? `Notes (${notes.notes.length})`
    : 'Notes';

  /** Opens an editor for a new or saved follow-up note. */
  const openEditor = (note?: LeadNote) => {
    if (!lead) return;

    openModal(LeadNoteModal, { note, onSave: details => notes.saveNote(details, note?.id) });
  };

  /** Opens confirmation for deleting the supplied follow-up note. */
  const requestDelete = (note: LeadNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Follow-up Note',
      message: 'Delete this follow-up note? This cannot be undone.',
      action: 'delete',
      onConfirm: () => notes.removeNote(note),
    });
  };

  let content: ReactNode;
  if (!lead) {
    content = <p className="dashboard__empty">Select a lead to view follow-up notes.</p>;
  } else if (notes.error) {
    content = <MessageOverlay inline messages={[{
      message: 'Follow-up notes unavailable',
      action: { label: 'Retry', onClick: notes.retry },
    }]} />;
  } else if (notes.notes.length === 0) {
    content = <p className="dashboard__empty">No follow-up notes recorded.</p>;
  } else {
    content = <div className="note-list">
      {notes.notes.map(note => <NoteRow
        key={note.id}
        ariaLabel="follow-up note"
        compact
        categoryLabel={<NoteCategoryLabel category="follow_up" label="Follow-up" />}
        date={note.createdAt}
        onView={() => openModal(LeadNoteDetailsModal, { note })}
        onEdit={canWrite ? () => openEditor(note) : undefined}
        onDelete={canWrite ? () => requestDelete(note) : undefined}
      />)}
    </div>;
  }

  return <Dashboard
    title={title}
    loading={notes.loading}
    loadingLabel="Loading follow-up notes…"
    action={canWrite ? <Button size="sm" variant="secondary" aria-label="Add follow-up note" disabled={!lead} onClick={() => openEditor()}>+ Add</Button> : undefined}
  >
    {content}
  </Dashboard>;
}

/** Opens a read-only view of the supplied follow-up note. */
function LeadNoteDetailsModal({ note }: { note: LeadNote }) {
  return <Modal data={note} title="Follow-up Note" content={LeadNoteDetails} />;
}

/** Displays the note's saved metadata and text. */
function LeadNoteDetails({ data }: ModalContentProps<LeadNote, never>) {
  return <NoteDetails
    categoryLabel={<NoteCategoryLabel category="follow_up" label="Follow-up" />}
    createdAt={data.createdAt}
    createdBy={data.createdBy}
    details={data.details}
  />;
}
