import type { ReactElement, ReactNode } from 'react';
import Button from '../../../../../common/components/Button/Button';
import { DashboardCard } from '../../../../../common/components/DashboardCard/DashboardCard';
import Modal from '../../../../../common/components/Modal/Modal';
import NoteDetails from '../../../../../common/features/Notes/NoteDetails/NoteDetails';
import NoteCategoryLabel from '../../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteRow from '../../../../../common/features/Notes/NoteRow/NoteRow';
import type { Lead } from '../../../types';
import useLeadNotes from './hooks/useLeadNotes';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import UnavailableState from '../../../../../common/components/UnavailableState/UnavailableState';
import LeadNoteModal from '../../LeadNoteModal/LeadNoteModal';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';

interface LeadNotesDashboardCardProps {
  queryKey: readonly unknown[];
  lead: Lead | null;
  canWrite: boolean;
}

/**
 * Displays the selected lead's notes and owns its note dialogs.
 * @param props - Page query prefix, selected lead, and note write permission.
 * @example <LeadNotesDashboardCard queryKey={['leads']} lead={lead} canWrite />
 */
export default function LeadNotesDashboardCard({
  queryKey,
  lead,
  canWrite,
}: LeadNotesDashboardCardProps): ReactElement {
  const notes = useLeadNotes(lead, queryKey);
  const editedNote = notes.noteModalTarget?.mode === 'edit' ? notes.noteModalTarget.note : undefined;
  const title = lead && !notes.loading && !notes.error
    ? `Notes (${notes.notes.length})`
    : 'Notes';
  usePageMessageReporter(undefined, notes.error ? 'Could not load follow-up notes.' : null, { label: 'Retry', onClick: notes.retry });

  let content: ReactNode;
  if (!lead) {
    content = <p className="dashboard-card__empty">Select a lead to view follow-up notes.</p>;
  } else if (notes.error) {
    content = <UnavailableState compact title="Follow-up notes unavailable" onRetry={notes.retry} />;
  } else if (notes.notes.length === 0) {
    content = <p className="dashboard-card__empty">No follow-up notes recorded.</p>;
  } else {
    content = <div className="note-list">
      {notes.notes.map(note => <NoteRow
        key={note.id}
        ariaLabel="follow-up note"
        compact
        categoryLabel={<NoteCategoryLabel category="follow_up" label="Follow-up" />}
        date={note.createdAt}
        onView={() => notes.openDetails(note)}
        onEdit={canWrite ? () => notes.openEditor(note) : undefined}
        onDelete={canWrite ? () => notes.requestDelete(note) : undefined}
      />)}
    </div>;
  }

  return <>
    <DashboardCard
      title={title}
      loading={notes.loading}
      loadingLabel="Loading follow-up notes…"
      action={canWrite ? <Button size="sm" variant="secondary" aria-label="Add follow-up note" disabled={!lead} onClick={notes.openCreate}>+ Add</Button> : undefined}
    >
      {content}
    </DashboardCard>
    <Modal
      isOpen={notes.selectedNote !== null}
      onClose={notes.closeDetails}
      title="Follow-up Note"
      footer={<Button variant="secondary" onClick={notes.closeDetails}>Close</Button>}
    >
      {notes.selectedNote && <NoteDetails
        categoryLabel={<NoteCategoryLabel category="follow_up" label="Follow-up" />}
        createdAt={notes.selectedNote.createdAt}
        createdByName={notes.selectedNote.createdByName}
        details={notes.selectedNote.details}
      />}
    </Modal>
    {lead && notes.noteModalTarget && <LeadNoteModal
      key={`${lead.id}:${editedNote?.id ?? 'new'}`}
      note={editedNote}
      onClose={notes.closeNoteModal}
      onSave={notes.saveNote}
    />}
    <ConfirmModal action={notes.confirmAction} onClose={notes.closeConfirmation} />
  </>;
}
