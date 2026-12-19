import Button from '../../../../../common/components/Button/Button';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import SearchInput from '../../../../../common/components/SearchInput/SearchInput';
import useManageRosterModal, { type UseManageRosterModalOptions } from './hooks/useManageRosterModal';
import { useProgramRoster } from './hooks/useProgramRoster';
import './ManageRosterModal.css';

export interface ManageRosterModalData {
  assignment: UseManageRosterModalOptions['assignment'];
  onSave: (assignment: UseManageRosterModalOptions['assignment'], youthIds: string[]) => Promise<void>;
}

interface RosterSelection {
  youthIds: string[];
}

/** Supplies the roster form and the save action for an assignment. */
export default function ManageRosterModal(data: ManageRosterModalData) {
  return <Modal
    data={data}
    title={({ assignment }: ManageRosterModalData) => `${assignment.program} - ${assignment.cycle} Roster`}
    content={RosterContent}
    onSave={({ youthIds }, { assignment, onSave }) => onSave(assignment, youthIds)}
  />;
}

/** Mounts the draft after the roster has loaded. */
function RosterContent({ data, formId, formRef, onSave }: ModalContentProps<ManageRosterModalData, RosterSelection>) {
  const roster = useProgramRoster(data.assignment);

  if (!roster.ready) {
    return roster.error
      ? <p role="alert">{roster.error} <Button onClick={() => { void roster.refresh().catch(() => undefined); }}>Retry</Button></p>
      : <p className="page-empty">Loading youth…</p>;
  }

  return <RosterForm assignment={data.assignment} roster={roster} formId={formId} formRef={formRef} onSave={onSave} />;
}

function RosterForm(props: UseManageRosterModalOptions & {
  roster: ReturnType<typeof useProgramRoster>;
} & Pick<ModalContentProps<ManageRosterModalData, RosterSelection>, 'formId' | 'formRef' | 'onSave'>) {
  const form = useManageRosterModal(props);

  return (
    <form id={props.formId} ref={props.roster.error ? undefined : props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
      {props.roster.error && <p className="form-error" role="alert">
        {props.roster.error} <Button onClick={() => { void props.roster.refresh().catch(() => undefined); }}>Retry</Button>
      </p>}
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
  );
}
