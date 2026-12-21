import type { AttendanceProgramCycle, AttendanceYouth } from '../../../../../../backend/src/common/contracts/attendance.schemas';
import { faToggleOff, faToggleOn } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Button from '../../../../common/components/Button/Button';
import FormDescription from '../../../../common/components/FormField/FormDescription';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';
import MessageOverlay from '../../../../common/components/MessageOverlay/MessageOverlay';
import useYouthAttendanceData from '../YouthDashboard/YouthAttendanceDashboard/hooks/useYouthAttendanceData';
import type { setAttendance } from './api/youthAttendance.api';
import type { YouthProfile } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import SessionAttendanceItem from './components/SessionAttendanceItem';
import useYouthAttendanceModal from './hooks/useYouthAttendanceModal';
import useYouthSessionNotes from './hooks/useYouthSessionNotes';
import './YouthAttendanceModal.css';

type AttendanceInput = Parameters<typeof setAttendance>;

export interface YouthAttendanceModalProps {
  queryKey: readonly unknown[];
  youth: YouthProfile;
  programCycle: AttendanceProgramCycle;
  canManageSessionNotes: boolean;
  onSave: (...args: AttendanceInput) => Promise<void>;
}

/** Opens the selected youth's attendance editor for one program cycle. */
export default function YouthAttendanceModal(data: YouthAttendanceModalProps) {
  return <Modal
    data={data}
    title="Manage Attendance"
    maxWidth="720px"
    content={YouthAttendanceContent}
    onSave={args => data.onSave(...args)}
    successMessage={() => 'Youth attendance saved.'}
  />;
}

/** Reads the same attendance query as the dashboard so note changes reach the open editor. */
function YouthAttendanceContent(props: ModalContentProps<YouthAttendanceModalProps, AttendanceInput>) {
  const { queryKey, youth, programCycle } = props.data;
  const { attendance, loading, error, retry } = useYouthAttendanceData(queryKey, youth.id);
  const group = attendance?.groups.find(({ programCycle: cycle }) =>
    cycle.programId === programCycle.programId && cycle.cycleId === programCycle.cycleId,
  );
  const participant = group?.youth.find(person => person.id === youth.id);

  return <>
    {error && <MessageOverlay inline messages={[{ message: error, action: { label: 'Retry', onClick: retry } }]} />}
    {loading && <p role="status">Loading attendance…</p>}
    {group && participant && <YouthAttendanceForm {...props}
      data={{ ...props.data, participant, programCycle: { ...programCycle, enrollmentRequired: group.programCycle.enrollmentRequired } }}
      refresh={retry} ready={!error} />}
    {!group && !loading && !error && <p className="empty-state">No attendance available.</p>}
  </>;
}

interface YouthAttendanceFormProps extends ModalContentProps<YouthAttendanceModalProps, AttendanceInput> {
  data: YouthAttendanceModalProps & { participant: AttendanceYouth };
  refresh: () => Promise<unknown>;
  ready: boolean;
}

/** Keeps draft statuses while note actions refresh the saved session data. */
function YouthAttendanceForm(props: YouthAttendanceFormProps) {
  const form = useYouthAttendanceModal(props.data);
  const { youth, programCycle, participant, canManageSessionNotes } = props.data;
  const sessionNotes = useYouthSessionNotes({
    youth: youth,
    enrollmentRequired: programCycle.enrollmentRequired,
    sessions: participant.sessions,
    refresh: props.refresh,
  });

  return <form className="youth-attendance-modal" id={props.formId} ref={props.ready ? props.formRef : undefined} onSubmit={form.handleSubmit(props.onSave)}>
    <div className="summary">
      <FormDescription>
        {youth.firstName} {youth.lastName}<span aria-hidden="true"> · </span>
        {programCycle.program}<span aria-hidden="true"> · </span>{programCycle.cycle}
      </FormDescription>
      {sessionNotes.sessionsWithNotes.length > 0 && (
        <div className="toolbar">
          <Button
            size="sm"
            variant="ghost"
            className="all-notes-toggle"
            aria-pressed={sessionNotes.allExpanded}
            onClick={sessionNotes.toggleAll}
          >
            <span>{sessionNotes.allExpanded ? 'Hide all notes' : 'Show all notes'}</span>
            <FontAwesomeIcon icon={sessionNotes.allExpanded ? faToggleOn : faToggleOff} aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>

    {participant.sessions.length === 0 && (
      <p className="empty-state">No sessions are available for this program and cycle.</p>
    )}

    {participant.sessions.length > 0 && (
      <div className="sessions">
        {participant.sessions.map(session => (
          <SessionAttendanceItem
            key={session.id}
            session={session}
            enrollmentRequired={programCycle.enrollmentRequired}
            status={form.draft.statuses[session.id] ?? ''}
            canManageSessionNotes={canManageSessionNotes}
            notesExpanded={sessionNotes.isExpanded(session.id)}
            onStatusChange={value => form.selectStatus(session.id, value)}
            onToggleNotes={() => sessionNotes.toggleSession(session.id)}
            onAddNote={() => sessionNotes.openEditor(session)}
            onViewNote={sessionNotes.viewNote}
            onEditNote={note => sessionNotes.openEditor(session, note)}
            onUnlinkNote={note => sessionNotes.requestUnlink(session, note)}
          />
        ))}
      </div>
    )}
  </form>;
}
