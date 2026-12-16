import Modal from '../../../../../common/components/Modal/Modal';
import { formatShortDate } from '../../../../../common/utils/date';

import Checklist from '../../../../../common/components/Checklist/Checklist';
import SessionAttendanceRoster from './SessionAttendanceRoster';
import useSessionAttendanceModal, { type UseSessionAttendanceModalOptions } from './hooks/useSessionAttendanceModal';

interface SessionAttendanceModalProps extends UseSessionAttendanceModalOptions {
  onClose: () => void;
}

/**
 * Owns one session's attendance choices until its dialog closes or finishes saving.
 * Callers mount this modal only while open (e.g. `{target && <SessionAttendanceModal key={target.session.id} ... />}`).
 * @param props - Saved session, loaded attendance, and save/close callbacks.
 * @example <SessionAttendanceModal session={session} roster={roster} onSave={save} onClose={close} />
 */
export default function SessionAttendanceModal(props: SessionAttendanceModalProps) {
  const form = useSessionAttendanceModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title="Attendance"
      maxWidth="720px"
      formId="attendance-form"
      status={form.submitStatus}
      statusMessages={form.statusMessages}
    >
      <form
        id="attendance-form"
        aria-busy={form.submitStatus === 'submitting'}
        onSubmit={form.submit}
      >
        <p className="attendance-modal__context">
          {formatShortDate(props.session.date)}
          {props.session.title ? ` · ${props.session.title}` : ''}
        </p>

        {form.isOpenRoster ? (
          <Checklist
            variant="form"
            ariaLabel="Youth attendance"
            options={form.youth.map(profile => ({ id: profile.id, label: `${profile.firstName} ${profile.lastName}` }))}
            value={form.draft.youthIds}
            onChange={form.selectYouthIds}
            loading={form.youthLoading}
            error={form.youthError}
            emptyMessage="No youth profiles available."
            search
            dynamicItems
          />
        ) : (
          <SessionAttendanceRoster
            roster={props.roster}
            statuses={form.draft.statuses}
            onStatusChange={form.selectStatus}
          />
        )}
      </form>
    </Modal>
  );
}
