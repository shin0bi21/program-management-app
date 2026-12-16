
import Button from '../../components/Button/Button';
import FormField from '../../components/FormField/FormField';
import Modal from '../../components/Modal/Modal';
import useSchoolForm, { type UseSchoolFormOptions } from './hooks/useSchoolForm';
import type { SchoolAction, SchoolSelection } from './types';

interface SchoolModalProps {
  workflow: {
    session: { action: SchoolAction; selection: SchoolSelection } | null;
    close: () => void;
  };
}

/**
 * Mounts a school form only while its selector has an active action.
 * @param props.workflow - Active action, supplied selector, and close callback.
 * @example <SchoolModal workflow={schoolModal} />
 */
export default function SchoolModal({ workflow }: SchoolModalProps) {
  if (!workflow.session) return null;

  const { action, selection } = workflow.session;
  const targetKey = action.type === 'add' ? 'add' : `${action.type}:${action.school.id}`;
  return <SchoolForm key={targetKey} action={action} selection={selection} onClose={workflow.close} />;
}

/**
 * Renders the mounted school action form.
 * @param props - Supplied action/selection and the callback that unmounts this form.
 * @example <SchoolForm action={{ type: 'edit', school }} selection={selection} onClose={close} />
 */
function SchoolForm({ action, selection, onClose }: UseSchoolFormOptions) {
  const { register, submit, submitStatus, error, isFormLocked, canSubmit } = useSchoolForm({ action, selection, onClose });
  const deleting = action.type === 'delete';

  let title = 'Add School';
  if (action.type === 'edit') title = 'Edit School';
  if (deleting) title = 'Delete School';

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={title}
      status={submitStatus}
      action={action.type === 'edit' ? 'update' : action.type}
      statusMessages={{ submitting: deleting ? 'Deleting school...' : 'Saving school...', error }}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={isFormLocked}>Cancel</Button>
          <Button
            type={deleting ? 'button' : 'submit'}
            form={deleting ? undefined : 'school-action-form'}
            variant={deleting ? 'danger' : 'primary'}
            onClick={deleting ? () => void submit() : undefined}
            disabled={isFormLocked || !canSubmit}
          >
            {deleting ? 'Confirm' : 'Save'}
          </Button>
        </>
      )}
    >
      {action.type === 'delete' ? (
        <p>Delete {action.school.name}? Schools assigned to youth profiles cannot be deleted.</p>
      ) : (
        <form id="school-action-form" onSubmit={submit}>
          <FormField id="school-name" label="School Name *">
            <input
              id="school-name"
              autoFocus
              required
              {...register('name')}
              disabled={isFormLocked}
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
}
