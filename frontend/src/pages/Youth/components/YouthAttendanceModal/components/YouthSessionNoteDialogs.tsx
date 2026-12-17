import type { SetSessionNoteInput } from '../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import Button from '../../../../../common/components/Button/Button';
import Modal from '../../../../../common/components/Modal/Modal';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { YouthProfile } from '../../../../../../../backend/src/contracts/youth/youth.schemas';
import SessionNoteModal from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteModal/SessionNoteModal';
import SessionNoteDetails from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteDetails/SessionNoteDetails';
import type { SessionNote } from '../../../../Programming/Sessions/types';
import type { SessionNoteTarget, SessionNoteUnlinkTarget } from '../types';

interface YouthSessionNoteDialogsProps {
  youth: YouthProfile | null;
  enrollmentRequired: boolean;
  noteTarget: SessionNoteTarget | null;
  detailTarget: SessionNote | null;
  unlinkTarget: SessionNoteUnlinkTarget | null;
  onSaveNote: (data: SetSessionNoteInput) => Promise<void>;
  onCloseNote: () => void;
  onCloseDetails: () => void;
  onConfirmUnlink: () => Promise<void>;
  onCloseUnlink: () => void;
}

/**
 * Displays the attendance interaction's supplied note targets and shared unlink confirmation.
 * @param props - Saved youth/note context and close/save/unlink actions.
 * @example <YouthSessionNoteDialogs {...noteTargets} />
 */
export default function YouthSessionNoteDialogs({
  youth,
  enrollmentRequired,
  noteTarget,
  detailTarget,
  unlinkTarget,
  onSaveNote,
  onCloseNote,
  onCloseDetails,
  onConfirmUnlink,
  onCloseUnlink,
}: YouthSessionNoteDialogsProps) {
  return (
    <>
      {noteTarget && (
        <SessionNoteModal
          key={`${noteTarget.session.id}:${noteTarget.note?.id ?? 'new'}:${youth?.id ?? ''}`}
          session={{ id: noteTarget.session.id, enrollmentRequired }}
          note={noteTarget.note ?? null}
          youthId={youth?.id}
          hideYouthSelection
          onSave={onSaveNote}
          onClose={onCloseNote}
        />
      )}

      <Modal
        isOpen={detailTarget !== null}
        onClose={onCloseDetails}
        title="Session Note"
        footer={<Button variant="secondary" onClick={onCloseDetails}>Close</Button>}
      >
        {detailTarget && <SessionNoteDetails note={detailTarget} />}
      </Modal>

      <ConfirmModal
        action={unlinkTarget && youth ? {
          title: 'Unlink Session Note',
          message: `Unlink this note from ${youth.firstName} ${youth.lastName}? The session note will remain available and any other youth links will be unchanged.`,
          confirmVariant: 'danger',
          successMessage: 'Session note unlinked.',
          onConfirm: onConfirmUnlink,
        } : null}
        onClose={onCloseUnlink}
      />
    </>
  );
}
