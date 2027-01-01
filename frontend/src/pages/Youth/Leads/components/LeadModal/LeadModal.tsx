import type { Lead, SetLeadInput } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import OutreachFormFields from '../../../../../common/features/OutreachForm/OutreachFormFields';
import { setLead } from '../../api/leads.api';
import useLeadModal, { type UseLeadModalOptions } from './hooks/useLeadModal';

export interface LeadModalProps extends UseLeadModalOptions {
  onSaved: (lead: Lead) => void;
}

/**
 * Edits a lead's intake details and saves them.
 * @param data - Lead to edit and a callback that receives the saved lead.
 * @example openModal(LeadModal, { lead, onSaved })
 */
export default function LeadModal(data: LeadModalProps) {
  return <Modal
    data={data}
    title="Edit Lead"
    content={LeadForm}
    onSave={async (input: SetLeadInput, data) => data.onSaved(await setLead(input, data.lead.id))}
    successMessage={() => 'Updated successfully.'}
  />;
}

/** Validates and submits the mounted lead draft. */
function LeadForm(props: ModalContentProps<LeadModalProps, SetLeadInput>) {
  const form = useLeadModal(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <OutreachFormFields idPrefix="lead" register={form.register} control={form.control} errors={form.errors} />
  </form>;
}
