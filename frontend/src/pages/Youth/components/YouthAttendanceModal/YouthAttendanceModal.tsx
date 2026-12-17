import type { AttendanceGroup } from '../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import { faToggleOff, faToggleOn } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Button from '../../../../common/components/Button/Button';
import Modal from '../../../../common/components/Modal/Modal';
import type { YouthProfile } from '../../../../../../backend/src/contracts/youth/youth.schemas';
import SessionAttendanceItem from './components/SessionAttendanceItem';
import YouthSessionNoteDialogs from './components/YouthSessionNoteDialogs';
import useYouthAttendanceModal, { type UseYouthAttendanceModalOptions } from './hooks/useYouthAttendanceModal';
import useYouthSessionNotes from './hooks/useYouthSessionNotes';
import './YouthAttendanceModal.css';

interface YouthAttendanceModalProps {
  youth: YouthProfile | null;
  attendance: AttendanceGroup | null;
  refresh: () => Promise<unknown>;
  canManageSessionNotes: boolean;
  onClose: () => void;
  onSave: UseYouthAttendanceModalOptions['onSave'];
}

interface AttendanceFormProps extends UseYouthAttendanceModalOptions, Omit<YouthAttendanceModalProps, 'youth' | 'attendance'> {
  youth: YouthProfile;
  attendance: AttendanceGroup;
}

/**
 * Mounts a fresh editor with the cycle attendance already loaded by its dashboard.
 * @param props - Supplied youth, complete cycle attendance and completion/refresh actions.
 * @example <YouthAttendanceModal youth={youth} attendance={attendance} refresh={retry} onClose={close} onSave={save} />
 */
export default function YouthAttendanceModal({ youth, attendance, ...props }: YouthAttendanceModalProps) {
  if (!youth || !attendance) return null;

  const participant = attendance.youth.find(person => person.id === youth.id);
  if (!participant) return null;

  const { programId, cycleId } = attendance.programCycle;
  return <AttendanceForm key={`${youth.id}:${programId}:${cycleId}`}
    youth={youth} attendance={attendance} participant={participant} {...props} />;
}

/**
 * Owns supplied attendance choices and child note dialogs until close or save completion.
 * @param props - Loaded cycle attendance, youth and completion/refresh actions.
 * @example <AttendanceForm {...loadedAttendanceProps} />
 */
function AttendanceForm(props: AttendanceFormProps) {
  const form = useYouthAttendanceModal(props);
  const sessionNotes = useYouthSessionNotes({
    youthId: props.youth.id,
    sessions: props.participant.sessions,
    refresh: props.refresh,
  });

  return (
    <>
      <Modal
        isOpen={!sessionNotes.isChildOpen}
        onClose={props.onClose}
        title="Manage Attendance"
        maxWidth="720px"
        formId="youth-attendance-form"
        save={form.save}
        statusMessages={form.statusMessages}
      >
        <form id="youth-attendance-form" onSubmit={form.submit}>
          <div className="youth-attendance-modal__summary">
            <p className="youth-attendance-modal__context">
              {props.youth.firstName} {props.youth.lastName}<span aria-hidden="true"> · </span>
              {props.attendance.programCycle.program}<span aria-hidden="true"> · </span>{props.attendance.programCycle.cycle}
            </p>
            {sessionNotes.sessionsWithNotes.length > 0 && (
              <div className="youth-attendance-modal__toolbar">
                <Button
                  size="sm"
                  variant="ghost"
                  className="youth-attendance-modal__all-notes-toggle"
                  aria-pressed={sessionNotes.allExpanded}
                  onClick={sessionNotes.toggleAll}
                >
                  <span>{sessionNotes.allExpanded ? 'Hide all notes' : 'Show all notes'}</span>
                  <FontAwesomeIcon icon={sessionNotes.allExpanded ? faToggleOn : faToggleOff} aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          {props.participant.sessions.length === 0 && (
            <p className="page-empty">No sessions are available for this program and cycle.</p>
          )}

          {props.participant.sessions.length > 0 && (
            <div className="youth-attendance-modal__sessions">
              {props.participant.sessions.map(session => (
                <SessionAttendanceItem
                  key={session.id}
                  session={session}
                  enrollmentRequired={props.attendance.programCycle.enrollmentRequired}
                  status={form.draft.statuses[session.id] ?? ''}
                  canManageSessionNotes={props.canManageSessionNotes}
                  notesExpanded={sessionNotes.isExpanded(session.id)}
                  onStatusChange={value => form.selectStatus(session.id, value)}
                  onToggleNotes={() => sessionNotes.toggleSession(session.id)}
                  onAddNote={() => sessionNotes.addNote(session)}
                  onViewNote={sessionNotes.viewNote}
                  onEditNote={note => sessionNotes.editNote(session, note)}
                  onUnlinkNote={note => sessionNotes.requestUnlink(session, note)}
                />
              ))}
            </div>
          )}
        </form>
      </Modal>

      <YouthSessionNoteDialogs
        youth={props.youth}
        enrollmentRequired={props.attendance.programCycle.enrollmentRequired}
        noteTarget={sessionNotes.noteTarget}
        detailTarget={sessionNotes.detailTarget}
        unlinkTarget={sessionNotes.unlinkTarget}
        onSaveNote={sessionNotes.saveNote}
        onCloseNote={sessionNotes.closeNote}
        onCloseDetails={sessionNotes.closeDetails}
        onConfirmUnlink={sessionNotes.confirmUnlink}
        onCloseUnlink={sessionNotes.closeUnlink}
      />
    </>
  );
}
