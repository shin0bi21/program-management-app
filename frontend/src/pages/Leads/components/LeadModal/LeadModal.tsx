import type { SetLeadInput } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';
import OutreachFormFields from '../../../../common/features/OutreachForm/OutreachFormFields';
import useLeadModal, { type UseLeadModalOptions } from './hooks/useLeadModal';

export interface LeadModalProps extends UseLeadModalOptions {
  onSave: (input: SetLeadInput) => Promise<void>;
}

/** Supplies the intake form for a new or saved lead. */
export default function LeadModal(data: LeadModalProps) {
  return <Modal
    data={data}
    title={data.lead ? 'Edit Lead' : 'Create Lead'}
    content={LeadForm}
    onSave={input => data.onSave(input)}
    successMessage={() => data.lead ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates and submits the mounted lead draft. */
function LeadForm(props: ModalContentProps<LeadModalProps, SetLeadInput>) {
  const form = useLeadModal(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <OutreachFormFields idPrefix="lead" register={form.register} control={form.control} errors={form.errors} />
  </form>;
}
