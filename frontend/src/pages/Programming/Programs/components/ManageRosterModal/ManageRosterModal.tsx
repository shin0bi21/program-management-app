import Button from '../../../../../common/components/Button/Button';
import Modal from '../../../../../common/components/Modal/Modal';
import SearchInput from '../../../../../common/components/SearchInput/SearchInput';
import useManageRosterModal, { type UseManageRosterModalOptions } from './hooks/useManageRosterModal';
import { useProgramRoster } from './hooks/useProgramRoster';
import './ManageRosterModal.css';

interface ManageRosterModalProps extends Omit<UseManageRosterModalOptions, 'roster'> {
  onClose: () => void;
}

interface RosterFormProps extends ManageRosterModalProps {
  roster: ReturnType<typeof useProgramRoster>;
}

/**
 * Loads eligible youth for the selected assignment before mounting its roster draft.
 * Callers mount this modal only while open (e.g. `{roster && <ManageRosterModal key={rosterKey} ... />}`).
 * @param props - Selected assignment and the owner's close and save actions.
 * @example <ManageRosterModal assignment={assignment} onClose={close} onSave={saveRoster} />
 */
export default function ManageRosterModal(props: ManageRosterModalProps) {
  const roster = useProgramRoster(props.assignment);

  if (!roster.ready) {
    return <Modal isOpen onClose={props.onClose} title={`${props.assignment.program} - ${props.assignment.cycle} Roster`}>
      {roster.error
        ? <p role="alert">{roster.error} <Button onClick={() => { void roster.refresh().catch(() => undefined); }}>Retry</Button></p>
        : <p className="page-empty">Loading youth…</p>}
    </Modal>;
  }

  return <RosterForm {...props} roster={roster} />;
}

/**
 * Edits a mounted roster selection and submits it through the modal's Save action.
 * @param props - Assignment, loaded roster with its search, and the owner's close and save actions.
 * @example <RosterForm {...props} roster={roster} />
 */
function RosterForm(props: RosterFormProps) {
  const form = useManageRosterModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={`${props.assignment.program} - ${props.assignment.cycle} Roster`}
      formId="manage-roster-form"
      save={form.save}
      statusMessages={form.statusMessages}
    >
      <form id="manage-roster-form" onSubmit={form.submit}>
        {props.roster.error && <p className="form-error" role="alert">{props.roster.error}</p>}
        <SearchInput
          className="manage-roster-search"
          label="Search youth"
          appliedValue={props.roster.appliedSearch}
          onApply={props.roster.setAppliedSearch}
          placeholder="Search by name or school"
        />
        <div className="manage-roster-list" aria-label="Program cycle roster">
          {props.roster.visibleYouth.map(profile => (
            <label key={profile.id} className="manage-roster-list__item">
              <input
                type="checkbox"
                checked={form.draft.youthIds.includes(profile.id)}
                onChange={event => form.selectYouthIds(event.target.checked
                  ? [...form.draft.youthIds, profile.id]
                  : form.draft.youthIds.filter(id => id !== profile.id))}
              />
              <span>
                <strong>{profile.firstName} {profile.lastName}</strong>
                <small>
                  Age {profile.age ?? '—'}
                  {profile.schoolName ? ` · ${profile.schoolName}` : ''}
                </small>
              </span>
            </label>
          ))}
          {props.roster.visibleYouth.length === 0 && !props.roster.error && (
            <p className="page-empty">{props.roster.youth.length ? 'No youth match your search.' : 'No eligible youth found.'}</p>
          )}
        </div>
      </form>
    </Modal>
  );
}
