import { useMemo } from 'react';
import Button from '../../../../../common/components/Button/Button';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import useManageRosterModal, { type UseManageRosterModalOptions } from './hooks/useManageRosterModal';
import { useProgramRoster } from './hooks/useProgramRoster';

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
      : <p className="empty-state">Loading youth…</p>;
  }

  return <RosterForm assignment={data.assignment} roster={roster} formId={formId} formRef={formRef} onSave={onSave} />;
}

function RosterForm(props: UseManageRosterModalOptions & {
  roster: ReturnType<typeof useProgramRoster>;
} & Pick<ModalContentProps<ManageRosterModalData, RosterSelection>, 'formId' | 'formRef' | 'onSave'>) {
  const form = useManageRosterModal(props);
  const options = useMemo(
    () => props.roster.youth.map(profile => ({
      id: profile.id,
      label: `${profile.firstName} ${profile.lastName} · Age ${profile.age ?? '—'}${profile.schoolName ? ` · ${profile.schoolName}` : ''}`,
    })),
    [props.roster.youth],
  );

  return (
    <form id={props.formId} ref={props.roster.error ? undefined : props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
      {props.roster.error && <p className="form-error" role="alert">
        {props.roster.error} <Button onClick={() => { void props.roster.refresh().catch(() => undefined); }}>Retry</Button>
      </p>}
      <Checklist
        ariaLabel="Program cycle roster"
        variant="form"
        dynamicItems
        search
        options={options}
        // The server's list always includes the youth already enrolled.
        savedOptions={undefined}
        selectedIds={form.draft.youthIds}
        onChange={form.selectYouthIds}
        emptyMessage="No eligible youth found."
      />
    </form>
  );
}
