import { useMemo } from 'react';
import Button from '../../../../../common/components/Button/Button';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { setProgramEnrollments } from '../../api/programCycleAssignments.api';
import useManageEnrollmentsModal, { type UseManageEnrollmentsModalOptions } from './hooks/useManageEnrollmentsModal';
import { useProgramEnrollments } from './hooks/useProgramEnrollments';

export interface ManageEnrollmentsModalProps extends Pick<UseManageEnrollmentsModalOptions, 'assignment'> {
  onSaved: () => Promise<void>;
}

interface EnrollmentSelection {
  youthIds: string[];
}

/**
 * Edits the youth enrolled in one program cycle and saves them.
 * @param data - Assignment to edit and a callback that finishes once the page has the saved enrollments.
 * @example openModal(ManageEnrollmentsModal, { assignment, onSaved: refreshProgramCycles })
 */
export default function ManageEnrollmentsModal(data: ManageEnrollmentsModalProps) {
  return <Modal
    data={data}
    title={({ assignment }: ManageEnrollmentsModalProps) => `${assignment.program} - ${assignment.cycle} Enrollments`}
    content={ManageEnrollmentsContent}
    onSave={async ({ youthIds }: EnrollmentSelection, { assignment, onSaved }) => {
      await setProgramEnrollments(assignment, { youthIds });
      await onSaved();
    }}
  />;
}

/** Mounts the draft after the enrollments have loaded. */
function ManageEnrollmentsContent({ data, formId, formRef, onSave }: ModalContentProps<ManageEnrollmentsModalProps, EnrollmentSelection>) {
  const enrollments = useProgramEnrollments(data.assignment);

  if (!enrollments.ready) {
    return enrollments.error
      ? <p role="alert">{enrollments.error} <Button onClick={() => { void enrollments.refresh().catch(() => undefined); }}>Retry</Button></p>
      : <LoadingSpinner label="Loading youth…" />;
  }

  return <ManageEnrollmentsForm assignment={data.assignment} enrollments={enrollments} formId={formId} formRef={formRef} onSave={onSave} />;
}

function ManageEnrollmentsForm(props: UseManageEnrollmentsModalOptions & {
  enrollments: ReturnType<typeof useProgramEnrollments>;
} & Pick<ModalContentProps<ManageEnrollmentsModalProps, EnrollmentSelection>, 'formId' | 'formRef' | 'onSave'>) {
  const form = useManageEnrollmentsModal(props);
  const options = useMemo(
    () => props.enrollments.youth.map(profile => ({
      id: profile.id,
      label: `${profile.firstName} ${profile.lastName} · Age ${profile.age ?? '—'}${profile.schoolName ? ` · ${profile.schoolName}` : ''}`,
    })),
    [props.enrollments.youth],
  );

  return (
    <form id={props.formId} ref={props.enrollments.error ? undefined : props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
      {props.enrollments.error && <p className="form-error" role="alert">
        {props.enrollments.error} <Button onClick={() => { void props.enrollments.refresh().catch(() => undefined); }}>Retry</Button>
      </p>}
      <Checklist
        ariaLabel="Program cycle enrollments"
        variant="form"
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
