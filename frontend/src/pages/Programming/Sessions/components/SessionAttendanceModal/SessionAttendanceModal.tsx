import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { formatShortDate } from '../../../../../common/utils/date';

import Checklist from '../../../../../common/components/Checklist/Checklist';
import FormDescription from '../../../../../common/components/FormField/FormDescription';
import SessionAttendanceRoster from './SessionAttendanceRoster';
import useSessionAttendanceModal from './hooks/useSessionAttendanceModal';

import type { Session } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionRosterMember, SetSessionAttendanceInput } from '../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import Button from '../../../../../common/components/Button/Button';

type AttendanceRecords = SetSessionAttendanceInput['records'];

export interface SessionAttendanceModalProps {
  session: Session;
  roster: SessionRosterMember[];
  onSave: (records: AttendanceRecords) => Promise<void>;
}

/** Supplies the attendance form for the selected session and loaded roster. */
export default function SessionAttendanceModal(data: SessionAttendanceModalProps) {
  return <Modal
    data={data}
    title="Attendance"
    maxWidth="720px"
    content={AttendanceForm}
    onSave={records => data.onSave(records)}
    successMessage={({ session }) => `Attendance successfully saved for ${session.title || `${session.program} session`}.`}
  />;
}

/** Renders and validates check-ins or enrolled roster statuses. */
function AttendanceForm(props: ModalContentProps<SessionAttendanceModalProps, AttendanceRecords>) {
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
        dynamicItems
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
