import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { resend2FASchema, verify2FASchema } from '../../../../../../backend/src/features/auth/common/contracts/auth.schemas';
import { verify2FA, resend2FA } from '../../../../auth/api/auth.api';
import { useAuth } from '../../../../auth/authContext';
import { getDeviceFingerprint, getDeviceName } from '../../../../auth/deviceFingerprint';
import { getLastAuthPath, setAuthData } from '../../../../auth/storage';

/**
 * Verifies the active sign-in's emailed code and resends it on request, with the code's expiry countdown.
 * @example const verification = useVerifyPassword(); <form onSubmit={verification.submit}>
 */
export const useVerifyPassword = () => {
  const [resendCooldown, setResendCooldown] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(300); // 5 minutes in seconds

  const navigate = useNavigate();
  const location = useLocation();
  const { login: updateAuthState } = useAuth();

  const context = resend2FASchema.body.safeParse(location.state);
  const userId = context.success ? context.data.userId : undefined;

  const form = useForm({
    resolver: zodResolver(verify2FASchema.body),
    defaultValues: { userId, code: '', trustDevice: false },
  });

  // Redirect if no userId
  useEffect(() => {
    if (!userId) {
      navigate('/login');
    }
  }, [userId, navigate]);

  // Countdown timer for code expiration
  const isCountingDown = timeRemaining > 0;
  useEffect(() => {
    if (!isCountingDown) return;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [isCountingDown]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => {
        setResendCooldown(resendCooldown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const resend = useMutation({
    mutationFn: (verifiedUserId: string) => resend2FA(verifiedUserId),
    onSuccess: () => {
      setResendCooldown(60); // 60 second cooldown
      setTimeRemaining(300); // Reset to 5 minutes
    },
  });
  const save = useMutation({
    mutationFn: async ({ userId, code, trustDevice }: z.output<typeof verify2FASchema.body>) => {
      const response = await verify2FA(
        userId,
        code,
        trustDevice === true,
        trustDevice ? getDeviceFingerprint() : undefined,
        trustDevice ? getDeviceName() : undefined,
      );

      // Store token and user data
      setAuthData(response.token, response.user);

      // Update auth context
      updateAuthState();

      // Navigate to last visited authenticated page, or settings as default
      // (matches the trusted-device branch in useLogin)
      navigate(getLastAuthPath(response.user.id));
    },
    onMutate: () => resend.reset(),
  });

  /** Sends a new code unless one was just sent; clears the last verification failure. @example resendCode() */
  const resendCode = () => {
    if (resend.isPending || resendCooldown > 0 || !userId) return;

    save.reset();
    resend.mutate(userId);
  };

  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    resend,
    resendCooldown,
    timeRemaining,
    resendCode,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
};
