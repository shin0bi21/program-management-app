import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';
import { loginSchema } from '../../../../../../backend/src/features/auth/contracts/auth.schemas';
import { login } from '../../../api/auth.api';
import { getDeviceFingerprint } from '../../../deviceFingerprint';
import { authSession } from '../../../session';

export interface UseSignInOptions {
  lockedEmail?: string;
  onVerificationRequired: (userId: string) => void;
}

/**
 * Owns credential validation, login submission, and authSession update for both /login and SessionExpiredModal.
 * @param options.lockedEmail - Fixed account email for in-place re-authentication; omit when editable.
 * @param options.onVerificationRequired - Runs with the challenge user ID when 2FA is required.
 * @example const signIn = useSignIn({ onVerificationRequired: openVerify });
 */
export function useSignIn({
  lockedEmail,
  onVerificationRequired,
}: UseSignInOptions) {
  const form = useForm({
    resolver: zodResolver(loginSchema.body),
    defaultValues: { email: lockedEmail ?? '', password: '' },
  });

  const save = useMutation({
    mutationFn: async (input: z.output<typeof loginSchema.body>) => {
      const email = lockedEmail ?? input.email;
      const response = await login(email, input.password, getDeviceFingerprint());

      if ('user' in response) {
        authSession.completeSignIn(response);
      } else {
        onVerificationRequired(response.userId);
      }
    },
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
