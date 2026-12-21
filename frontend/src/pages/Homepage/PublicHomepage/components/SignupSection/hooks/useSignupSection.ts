import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';

import { publicLeadSchema } from '../../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import { ApiError } from '../../../../../../http/errors';
import { submitPublicLead } from '../../../api/publicHomepage.api';

/**
 * Saves one mounted public intake draft, preserving rejected values for correction.
 * @param onSuccess - Ends this form instance after the server accepts the submission.
 * @example useSignupSection(showFeedback) // starts with blank fields and unselected choices
 */
export function useSignupSection(onSuccess: () => void) {
  const form = useForm({
    resolver: zodResolver(publicLeadSchema.body),
    defaultValues: {
      youthFirstName: '',
      youthLastName: '',
      dateOfBirth: '',
      school: '',
      contactPhoneNumber: '',
      submittedByRole: undefined,
      contactRelationship: undefined,
      discoverySource: undefined,
      notes: '',
      website: '',
    },
  });

  /** Submits the validated intake; server field errors return to their fields for correction. */
  const save = useMutation({
    mutationFn: submitPublicLead,
    onSuccess,
    onError: cause => {
      if (!(cause instanceof ApiError)) return;
      for (const detail of cause.details ?? []) {
        const field = publicLeadSchema.body.keyof().safeParse(detail.field.replace(/^body\./, ''));
        if (field.success) form.setError(field.data, { message: detail.message });
      }
    },
  });

  return {
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
    save,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
