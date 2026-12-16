import Modal from '../../../../common/components/Modal/Modal';
import OutreachFormFields from '../../../../common/features/OutreachForm/OutreachFormFields';
import useLeadModal, { type UseLeadModalOptions } from './hooks/useLeadModal';

interface LeadModalProps extends UseLeadModalOptions {
  onClose: () => void;
}

/**
 * Edits one supplied lead or an empty intake form until close or save completion.
 * Callers mount this modal only while open (e.g. `{target && <LeadModal key={targetKey} ... />}`).
 * @param props - Initial saved values and completion actions.
 * @example <LeadModal lead={lead} onClose={close} onSave={save} />
 */
export default function LeadModal(props: LeadModalProps) {
  const form = useLeadModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={props.lead ? 'Edit Lead' : 'Create Lead'}
      formId="lead-form"
      status={form.submitStatus}
      action={form.action}
      statusMessages={form.statusMessages}
    >
      <form id="lead-form" onSubmit={form.submit}>
        <OutreachFormFields
          idPrefix="lead"
          register={form.register}
          control={form.control}
          errors={form.errors}
        />
      </form>
    </Modal>
  );
}
