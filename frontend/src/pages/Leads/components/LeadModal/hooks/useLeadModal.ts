import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { setLeadSchema, type Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

export interface UseLeadModalOptions {
  lead?: Lead;
}

/** Initializes one mounted lead editor and validates submitted fields. */
export default function useLeadModal({ lead }: UseLeadModalOptions) {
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
  return {
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
    handleSubmit: form.handleSubmit,
  };
}
