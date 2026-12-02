import type { ReactElement } from 'react';
import Modal from '../../../../common/components/Modal/Modal';
import ModalFormFooter from '../../../../common/components/Modal/components/ModalFormFooter';
import OutreachFormFields from '../../../../common/features/OutreachForm/OutreachFormFields';
import type { SaveLeadInput } from '../../api/leads.api';
import type { Lead } from '../../types';
import useLeadModal from './hooks/useLeadModal';

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (input: SaveLeadInput) => Promise<void>;
  lead?: Lead;
}

type LeadFormProps = Omit<LeadModalProps, 'isOpen'>;

/**
 * Mounts a fresh lead editor for the supplied open target.
 * @param props - Visibility, optional saved lead, and close/save actions.
 * @example <LeadModal isOpen lead={lead} onClose={close} onSave={save} />
 */
export default function LeadModal({ isOpen, ...props }: LeadModalProps): ReactElement | null {
  return isOpen ? <LeadForm key={props.lead?.id ?? 'new'} {...props} /> : null;
}

/**
 * Edits one supplied lead or an empty intake form until close or save completion.
 * @param props - Initial saved values and completion actions.
 * @example <LeadForm onClose={close} onSave={save} />
 */
function LeadForm({ onClose, onSave, lead }: LeadFormProps): ReactElement {
  const isEdit = lead !== undefined;
  const {
    register,
    control,
    errors,
    handleSubmit,
    onValid,
    submitStatus,
    error,
  } = useLeadModal({ onSave, lead });
  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';

  const footer = (
    <ModalFormFooter
      formId="lead-form"
      submitStatus={submitStatus}
      onClose={onClose}
    />
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Lead' : 'Create Lead'}
      footer={footer}
      status={submitStatus}
      statusMessages={{
        submitting: isEdit ? 'Updating lead...' : 'Creating lead...',
        success: isEdit ? 'Lead updated successfully!' : 'Lead created successfully!',
        error,
      }}
    >
      <form id="lead-form" onSubmit={handleSubmit(onValid)}>
        <OutreachFormFields
          idPrefix="lead"
          register={register}
          control={control}
          errors={errors}
          disabled={isFormLocked}
        />
      </form>
    </Modal>
  );
}
