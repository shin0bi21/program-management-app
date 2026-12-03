import type { ReactElement } from 'react';
import Modal from '../../../../common/components/Modal/Modal';
import OutreachFormFields from '../../../../common/features/OutreachForm/OutreachFormFields';
import type { SaveLeadInput } from '../../api/leads.api';
import type { Lead } from '../../types';
import useLeadModal from './hooks/useLeadModal';

interface LeadModalProps {
  onClose: () => void;
  onSave: (input: SaveLeadInput) => Promise<void>;
  lead?: Lead;
}

/**
 * Edits one supplied lead or an empty intake form until close or save completion.
 * Callers mount this modal only while open (e.g. `{target && <LeadModal key={targetKey} ... />}`).
 * @param props - Initial saved values and completion actions.
 * @example <LeadModal lead={lead} onClose={close} onSave={save} />
 */
export default function LeadModal({ onClose, onSave, lead }: LeadModalProps): ReactElement {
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

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Lead' : 'Create Lead'}
      formId="lead-form"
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
