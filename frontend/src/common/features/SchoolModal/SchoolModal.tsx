import ConfirmModal from '../../components/ConfirmModal/ConfirmModal';
import FormField from '../../components/FormField/FormField';
import Modal from '../../components/Modal/Modal';
import useSchoolForm, { type UseSchoolFormOptions } from './hooks/useSchoolForm';
import type useSchoolModal from './hooks/useSchoolModal';

type SchoolModalOwner = ReturnType<typeof useSchoolModal>;

interface SchoolModalProps {
  session: SchoolModalOwner['session'];
  onClose: () => void;
  onSave: SchoolModalOwner['save'];
  onDelete: SchoolModalOwner['remove'];
}

/**
 * Mounts a school form, or a delete confirmation, only while its selector has an active action.
 * @param props - Active action with its supplied selector, and the owner's close, save, and delete actions.
 * @example <SchoolModal session={schoolModal.session} onClose={schoolModal.close} onSave={schoolModal.save} onDelete={schoolModal.remove} />
 */
export default function SchoolModal({ session, onClose, onSave, onDelete }: SchoolModalProps) {
  if (!session) return null;

  const { action } = session;
  if (action.type === 'delete') {
    return (
      <ConfirmModal
        action={{
          title: 'Delete School',
          message: `Delete ${action.school.name}? Schools assigned to youth profiles cannot be deleted.`,
          confirmVariant: 'danger',
          onConfirm: onDelete,
        }}
        onClose={onClose}
      />
    );
  }

  const school = action.type === 'edit' ? action.school : undefined;
  return <SchoolForm key={school?.id ?? 'add'} school={school} onSave={onSave} onClose={onClose} />;
}

/**
 * Renders the mounted school name form.
 * @param props - Saved school when renaming, and the owner's save and close actions.
 * @example <SchoolForm school={school} onSave={save} onClose={close} />
 */
function SchoolForm(props: UseSchoolFormOptions & { onClose: () => void }) {
  const form = useSchoolForm(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={props.school ? 'Edit School' : 'Add School'}
      formId="school-action-form"
      save={form.save}
      action={form.action}
      statusMessages={form.statusMessages}
    >
      <form id="school-action-form" onSubmit={form.submit}>
        <FormField id="school-name" label="School Name *" error={form.errors.name?.message}>
          <input
            id="school-name"
            autoFocus
            required
            {...form.register('name')}
          />
        </FormField>
      </form>
    </Modal>
  );
}
