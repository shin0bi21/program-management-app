import type { ReactElement } from 'react';
import type { SessionAttendanceRecord } from '../../api/sessions.api';
import Modal from '../../../../../common/components/Modal/Modal';
import type { Session } from '../../../../../common/types/session';
import type { SessionRosterMember } from '../../types';
import { formatShortDate } from '../../../../../common/utils/date';

import SessionAttendanceRoster from './SessionAttendanceRoster';
import OpenAttendancePicker from './OpenAttendancePicker';
import useSessionAttendanceModal from './hooks/useSessionAttendanceModal';

interface SessionAttendanceModalProps {
  session: Session;
  roster: SessionRosterMember[];
  onSave: (records: SessionAttendanceRecord[]) => Promise<void>;
  onClose: () => void;
}

/**
 * Owns one session's attendance choices until its dialog closes or finishes saving.
 * Callers mount this modal only while open (e.g. `{target && <SessionAttendanceModal key={target.session.id} ... />}`).
 * @param props - Saved session, loaded attendance, and save/close callbacks.
 * @example <SessionAttendanceModal session={session} roster={roster} onSave={save} onClose={close} />
 */
export default function SessionAttendanceModal({
  session,
  roster,
  onSave,
  onClose,
}: SessionAttendanceModalProps): ReactElement {
  const workflow = useSessionAttendanceModal({ session, roster, onSave });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Attendance"
      maxWidth="720px"
      formId="attendance-form"
      submitDisabled={workflow.submitDisabled}
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
    >
      <form
        id="attendance-form"
        aria-busy={workflow.submitStatus === 'submitting'}
        onSubmit={workflow.submit}
      >
        <p className="attendance-modal__context">
          {formatShortDate(session.date)}
          {session.title ? ` · ${session.title}` : ''}
        </p>

        {workflow.youthError && (
          <p className="form-error" role="alert">{workflow.youthError}</p>
        )}

        {workflow.isOpenRoster ? (
          <OpenAttendancePicker
            youth={workflow.youth}
            selectedYouthIds={workflow.selectedYouthIds}
            loading={workflow.attendanceLoading}
            unavailable={workflow.attendanceUnavailable}
            disabled={workflow.controlsDisabled}
            onToggle={workflow.toggleOpenAttendee}
          />
        ) : (
          <SessionAttendanceRoster
            roster={workflow.roster}
            selections={workflow.selections}
            disabled={workflow.controlsDisabled}
            onStatusChange={workflow.updateAttendanceStatus}
          />
        )}
      </form>
    </Modal>
  );
}
