import FormField from '../../components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../components/Modal/Modal';
import type { SetSchoolInput } from '../../../../../backend/src/features/youth/schools/contracts/school.schemas';
import type { SchoolReference } from '../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';
import useSchoolForm, { type UseSchoolFormOptions } from './hooks/useSchoolForm';

interface SchoolModalProps extends UseSchoolFormOptions {
  onSave: (name: SchoolReference['name']) => Promise<void>;
}

/** Supplies the school name form and its submit action for one opening. */
export default function SchoolModal(data: SchoolModalProps) {
  return <Modal
    data={data}
    title={data.school ? 'Edit School' : 'Add School'}
    content={SchoolForm}
    onSave={({ name }) => data.onSave(name)}
    successMessage={() => data.school ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Renders the saved or empty school name and submits it after validation. */
function SchoolForm(props: ModalContentProps<SchoolModalProps, SetSchoolInput>) {
  const form = useSchoolForm(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <FormField id="school-name" label="School Name *" error={form.formState.errors.name?.message}>
      <input id="school-name" required {...form.register('name')} />
    </FormField>
  </form>;
}
