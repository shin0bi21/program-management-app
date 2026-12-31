import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { formatShortDate } from '../../../../../common/utils/date';

import Checklist from '../../../../../common/components/Checklist/Checklist';
import FormDescription from '../../../../../common/components/FormField/FormDescription';
import { setSessionAttendance } from '../../api/sessions.api';
import SessionAttendanceRoster from './SessionAttendanceRoster';
import useSessionAttendanceModal, { type UseSessionAttendanceModalOptions } from './hooks/useSessionAttendanceModal';

import type { SetSessionAttendanceInput } from '../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import Button from '../../../../../common/components/Button/Button';

type AttendanceRecords = SetSessionAttendanceInput['records'];

export interface SessionAttendanceModalProps extends UseSessionAttendanceModalOptions {
  onSaved: () => Promise<void>;
}

/**
 * Marks attendance for a session and saves it.
 * @param data - Session, its loaded roster, and a callback that reloads the roster before the editor closes.
 * @example openModal(SessionAttendanceModal, { session, roster, onSaved })
 */
export default function SessionAttendanceModal(data: SessionAttendanceModalProps) {
  return <Modal
    data={data}
    title="Attendance"
    maxWidth="720px"
    content={SessionAttendanceForm}
    onSave={async records => {
      await setSessionAttendance(data.session.id, records);
      await data.onSaved();
    }}
    successMessage={({ session }) => `Attendance successfully saved for ${session.title || `${session.program} session`}.`}
  />;
}

/** Renders and validates check-ins or enrolled roster statuses. */
function SessionAttendanceForm(props: ModalContentProps<SessionAttendanceModalProps, AttendanceRecords>) {
  const form = useSessionAttendanceModal(props.data);

  return <form id={props.formId} ref={form.youthLoading || form.youthError ? undefined : props.formRef}
    onSubmit={form.handleSubmit(props.onSave)}>
    <FormDescription>
      {formatShortDate(props.data.session.date)}
      {props.data.session.title ? ` · ${props.data.session.title}` : ''}
    </FormDescription>

    {form.isOpenRoster ? (
      <Checklist
        variant="form"
        ariaLabel="Youth attendance"
        options={form.youth.map(profile => ({ id: profile.id, label: `${profile.firstName} ${profile.lastName}` }))}
        savedOptions={props.data.roster.map(member => ({ id: member.youthId, label: `${member.firstName} ${member.lastName}` }))}
        selectedIds={form.draft.youthIds}
        onChange={form.selectYouthIds}
        loading={form.youthLoading}
        error={form.youthError && <>
          {form.youthError} <Button onClick={() => { void form.retryYouth(); }}>Retry</Button>
        </>}
        emptyMessage="No youth profiles available."
        search
      />
    ) : (
      <SessionAttendanceRoster
        roster={props.data.roster}
        statuses={form.draft.statuses}
        onStatusChange={form.selectStatus}
      />
    )}
  </form>;
}
