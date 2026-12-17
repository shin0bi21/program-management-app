import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import { setLeadSchema, type SetLeadInput } from '../../../../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { Lead } from '../../../types';

export interface UseLeadModalOptions {
  onSave: (input: SetLeadInput) => Promise<void>;
  lead?: Lead;
}

/**
 * Initializes one mounted lead editor from supplied values and hands the validated lead to its owner.
 * @param options - Saved target, if editing, and owner save callback.
 * @example useLeadModal({ lead, onSave }) // starts from the supplied lead
 */
export default function useLeadModal({ onSave, lead }: UseLeadModalOptions) {
  const form = useForm({
    resolver: zodResolver(setLeadSchema.body),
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
  const save = useMutation({
    mutationFn: (input: SetLeadInput) => onSave(input),
  });

  const action: ModalAction = lead ? 'update' : 'add';
  return {
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: lead ? 'Updating lead...' : 'Creating lead...',
      error: lead ? 'Unable to update lead' : 'Unable to create lead',
    },
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
