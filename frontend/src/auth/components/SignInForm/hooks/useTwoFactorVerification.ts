import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';
import { verify2FASchema } from '../../../../../../backend/src/features/auth/contracts/auth.schemas';
import { resend2FA, verify2FA } from '../../../api/auth.api';
import { getDeviceFingerprint, getDeviceName } from '../../../deviceFingerprint';
import { authSession } from '../../../session';

const CODE_EXPIRY_SECONDS = 300;
const RESEND_COOLDOWN_SECONDS = 60;

export interface UseTwoFactorVerificationOptions {
  userId: string;
  defaultTrustDevice?: boolean;
}

/**
 * Owns 2FA code verification, resend cooldown, expiry countdown, and authSession completion.
 * @param options.userId - Account awaiting verification after sign-in.
 * @param options.defaultTrustDevice - Initial value for the trusted-device checkbox.
 * @example const verification = useTwoFactorVerification({ userId });
 */
export function useTwoFactorVerification({
  userId,
  defaultTrustDevice = false,
}: UseTwoFactorVerificationOptions) {
  const [resendCooldown, setResendCooldown] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(CODE_EXPIRY_SECONDS);

  const form = useForm({
    resolver: zodResolver(verify2FASchema.body),
    defaultValues: { userId, code: '', trustDevice: defaultTrustDevice },
  });

  const isCountingDown = timeRemaining > 0;
  useEffect(() => {
    if (!isCountingDown) return undefined;

    const timer = setInterval(() => {
      setTimeRemaining(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [isCountingDown]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;

    const timer = setTimeout(() => {
      setResendCooldown(resendCooldown - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const resend = useMutation({
    mutationFn: (verifiedUserId: string) => resend2FA(verifiedUserId),
    onSuccess: () => {
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setTimeRemaining(CODE_EXPIRY_SECONDS);
    },
  });

  const save = useMutation({
    mutationFn: async ({ userId: verifiedUserId, code, trustDevice }: z.output<typeof verify2FASchema.body>) => {
      const trusted = trustDevice === true;
      const session = await verify2FA(
        verifiedUserId,
        code,
        trusted,
        trusted ? getDeviceFingerprint() : undefined,
        trusted ? getDeviceName() : undefined,
      );

      authSession.completeSignIn(session);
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
}
