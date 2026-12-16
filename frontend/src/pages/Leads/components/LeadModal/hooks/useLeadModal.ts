import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import {
  outreachFormSchema,
  type OutreachFormValues,
} from '../../../../../common/features/OutreachForm/outreachFormSchema';
import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import type { SaveLeadInput } from '../../../api/leads.api';
import type { Lead } from '../../../types';

export interface UseLeadModalOptions {
  onSave: (input: SaveLeadInput) => Promise<void>;
  lead?: Lead;
}

/**
 * Initializes one mounted lead editor from supplied values and delegates normalized saves to its owner.
 * @param options - Saved target, if editing, and owner save callback.
 * @example useLeadModal({ lead, onSave }) // starts from the supplied lead
 */
export default function useLeadModal({ onSave, lead }: UseLeadModalOptions) {
  const { register, handleSubmit, control, setError, formState } = useForm<OutreachFormValues>({
    resolver: zodResolver(outreachFormSchema),
    defaultValues: {
      youthFirstName: lead?.youthFirstName ?? '',
      youthLastName: lead?.youthLastName ?? '',
      dateOfBirth: lead?.dateOfBirth ?? '',
      school: lead?.school ?? '',
      contactPhoneNumber: lead?.contactPhoneNumber ?? '',
      contactRelationship: lead?.contactRelationship,
      discoverySource: lead?.discoverySource,
      notes: lead?.notes ?? '',
    },
  });
  const { errors } = formState;
  const error = errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Saves trimmed lead fields once the outreach schema accepts the draft.
   * @example await submit() // onSave({ youthFirstName: 'Avery', ..., notes: undefined })
   */
  const submit = handleSubmit(async data => {
    try {
      const payload: SaveLeadInput = {
        youthFirstName: data.youthFirstName.trim(),
        youthLastName: data.youthLastName.trim(),
        dateOfBirth: data.dateOfBirth,
        school: data.school.trim(),
        contactPhoneNumber: data.contactPhoneNumber.trim(),
        contactRelationship: data.contactRelationship,
        discoverySource: data.discoverySource,
        notes: data.notes.trim() || undefined,
      };
      await onSave(payload);
    } catch (err) {
      setError('root.submission', { message: getErrorMessage(err, lead ? 'Unable to update lead' : 'Unable to create lead') });
    }
  });

  const action: ModalAction = lead ? 'update' : 'add';
  return {
    register,
    control,
    errors,
    submitStatus,
    action,
    statusMessages: {
      submitting: lead ? 'Updating lead...' : 'Creating lead...',
      error,
    },
    submit,
  };
}
