import Button from '../../components/Button/Button';
import FormField from '../../components/FormField/FormField';
import Modal from '../../components/Modal/Modal';
import useSchoolForm, { type UseSchoolFormOptions } from './hooks/useSchoolForm';
import type useSchoolModal from './hooks/useSchoolModal';

interface SchoolModalProps {
  session: ReturnType<typeof useSchoolModal>['session'];
  onClose: () => void;
}

/**
 * Mounts a school form only while its selector has an active action.
 * @param props - Active action with its supplied selector, and the callback that ends it.
 * @example <SchoolModal session={schoolModal.session} onClose={schoolModal.close} />
 */
export default function SchoolModal({ session, onClose }: SchoolModalProps) {
  if (!session) return null;

  const { action, selection } = session;
  const targetKey = action.type === 'add' ? 'add' : `${action.type}:${action.school.id}`;
  return <SchoolForm key={targetKey} action={action} selection={selection} onClose={onClose} />;
}

/**
 * Renders the mounted school action form.
 * @param props - Supplied action/selection and the callback that unmounts this form.
 * @example <SchoolForm action={{ type: 'edit', school }} selection={selection} onClose={close} />
 */
function SchoolForm(props: UseSchoolFormOptions) {
  const form = useSchoolForm(props);
  const deleting = props.action.type === 'delete';

  let title = 'Add School';
  if (props.action.type === 'edit') title = 'Edit School';
  if (deleting) title = 'Delete School';

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={title}
      status={form.submitStatus}
      action={form.action}
      statusMessages={form.statusMessages}
      footer={(
        <>
          <Button variant="secondary" onClick={props.onClose}>Cancel</Button>
          <Button
            type={deleting ? 'button' : 'submit'}
            form={deleting ? undefined : 'school-action-form'}
            variant={deleting ? 'danger' : 'primary'}
            onClick={deleting ? () => void form.submit() : undefined}
          >
            {deleting ? 'Confirm' : 'Save'}
          </Button>
        </>
      )}
    >
      {props.action.type === 'delete' ? (
        <p>Delete {props.action.school.name}? Schools assigned to youth profiles cannot be deleted.</p>
      ) : (
        <form id="school-action-form" onSubmit={form.submit}>
          <FormField id="school-name" label="School Name *">
            <input
              id="school-name"
              autoFocus
              required
              {...form.register('name')}
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
}
