import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { setLeadSchema } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadModalProps } from '../LeadModal';

/** Initializes one mounted lead editor and validates submitted fields. */
export default function useLeadModal({ lead }: Pick<LeadModalProps, 'lead'>) {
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
