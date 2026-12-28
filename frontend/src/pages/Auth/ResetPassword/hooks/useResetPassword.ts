import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { resetPasswordFormSchema, type resetPasswordSchema } from '../../../../../../backend/src/features/auth/common/contracts/auth.schemas';
import { resetPassword } from '../../../../auth/api/auth.api';

/**
 * Validates and saves one mounted password draft using the supplied recovery token.
 * @param token - Recovery token; an empty token cannot submit.
 * @param onSuccess - Ends the editor and starts the route's completion feedback.
 * @example useResetPassword(token, finishReset) // initializes empty password fields
 */
export function useResetPassword(token: string, onSuccess: () => void) {
  const form = useForm({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { token, newPassword: '', confirmPassword: '' },
  });
  const save = useMutation({
    mutationFn: ({ token, newPassword }: z.output<typeof resetPasswordSchema.body>) => resetPassword(token, newPassword),
    onSuccess,
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
