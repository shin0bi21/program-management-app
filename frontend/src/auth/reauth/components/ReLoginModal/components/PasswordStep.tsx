import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { loginSchema } from '../../../../../../../backend/src/features/auth/common/contracts/auth.schemas';
import Button from '../../../../../common/components/Button/Button';
import FormField from '../../../../../common/components/FormField/FormField';

interface PasswordStepProps {
  email: string;
  error: string;
  onSubmit: (password: string) => void | Promise<void>;
}

export default function PasswordStep({
  email,
  error,
  onSubmit,
}: PasswordStepProps) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema.body.pick({ password: true })),
    defaultValues: { password: '' },
  });

  return (
    <form onSubmit={handleSubmit(({ password }) => onSubmit(password))}>
      <FormField id="relogin-email" label="Email">
        <input
          id="relogin-email"
          type="email"
          value={email}
          disabled
        />
      </FormField>

      <FormField id="relogin-password" label="Password" error={errors.password?.message}>
        <input
          id="relogin-password"
          type="password"
          {...register('password')}
          placeholder="Enter your password"
          autoFocus
          required
        />
      </FormField>

      {error && <p className="form-error" role="alert">{error}</p>}

      <Button type="submit" fullWidth disabled={isSubmitting}>
        {isSubmitting ? 'Verifying...' : 'Continue'}
      </Button>
    </form>
  );
}
