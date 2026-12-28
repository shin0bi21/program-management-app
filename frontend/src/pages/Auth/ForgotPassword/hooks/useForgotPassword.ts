import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { forgotPasswordSchema } from '../../../../../../backend/src/features/auth/common/contracts/auth.schemas';
import { forgotPassword } from '../../../../auth/api/auth.api';

/**
 * Submits one mounted reset-request form, preserving its email after a failed request.
 * @param onSuccess - Completes this editor and shows the route's confirmation.
 * @example useForgotPassword(showConfirmation) // starts with an empty email
 */
export const useForgotPassword = (onSuccess: () => void) => {
  const form = useForm({
    resolver: zodResolver(forgotPasswordSchema.body),
    defaultValues: { email: '' },
  });
  const save = useMutation({
    mutationFn: ({ email }: z.output<typeof forgotPasswordSchema.body>) => forgotPassword(email),
    onSuccess,
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
};
