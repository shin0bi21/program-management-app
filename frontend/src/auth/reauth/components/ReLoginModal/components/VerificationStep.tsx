import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { verify2FASchema } from '../../../../../../../backend/src/features/auth/common/contracts/auth.schemas';
import Button from '../../../../../common/components/Button/Button';
import FormDescription from '../../../../../common/components/FormField/FormDescription';
import FormField from '../../../../../common/components/FormField/FormField';

interface VerificationStepProps {
  email: string;
  error: string;
  resending: boolean;
  onSubmit: (code: string) => void | Promise<void>;
  onResend: () => void | Promise<void>;
}

export default function VerificationStep({
  email,
  error,
  resending,
  onSubmit,
  onResend,
}: VerificationStepProps) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(verify2FASchema.body.pick({ code: true })),
    defaultValues: { code: '' },
  });

  return (
    <form onSubmit={handleSubmit(({ code }) => onSubmit(code))}>
      <FormDescription>
        A verification code was sent to <strong>{email}</strong>.
      </FormDescription>

      <FormField id="relogin-code" label="Verification Code" error={errors.code?.message}>
        <input
          id="relogin-code"
          type="text"
          {...register('code')}
          placeholder="6-digit code"
          maxLength={6}
          autoFocus
          required
        />
      </FormField>

      {error && <p className="form-error" role="alert">{error}</p>}

      <Button type="submit" fullWidth disabled={isSubmitting}>
        {isSubmitting ? 'Verifying...' : 'Verify'}
      </Button>

      <Button type="button" variant="ghost" fullWidth onClick={() => void onResend()} disabled={resending}>
        {resending ? 'Sending...' : 'Resend code'}
      </Button>
    </form>
  );
}
