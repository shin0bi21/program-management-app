import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { loginSchema } from '../../../../../../backend/src/contracts/auth/auth.schemas';
import { login } from '../../../../auth/auth.api';
import { useAuth } from '../../../../auth/authContext';
import { getDeviceFingerprint } from '../../../../auth/deviceFingerprint';
import { getLastAuthPath, setAuthData } from '../../../../auth/storage';

/**
 * Signs one mounted login form in, then opens the user's last page or two-factor verification.
 * @example const login = useLogin(); <form onSubmit={login.submit}>
 */
export const useLogin = () => {
  const navigate = useNavigate();
  const { login: updateAuthState } = useAuth();
  const form = useForm({
    resolver: zodResolver(loginSchema.body),
    defaultValues: { email: '', password: '' },
  });
  const save = useMutation({
    mutationFn: async ({ email, password }: z.output<typeof loginSchema.body>) => {
      const response = await login(email, password, getDeviceFingerprint());
      if (response.token) {
        setAuthData(response.token, response.user);
        updateAuthState();
        navigate(getLastAuthPath(response.user.id));
      } else if (response.requiresVerification) {
        navigate('/verify-password', { state: { userId: response.userId } });
      }
    },
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
};
