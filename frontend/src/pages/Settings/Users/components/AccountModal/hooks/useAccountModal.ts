import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getErrorMessage } from '../../../../../../http/errors';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { User } from '../../../types';
import { accountSchema, type AccountFormData } from '../accountSchema';

export interface UseAccountModalOptions {
  onSave: (data: Partial<User>) => Promise<void>;
  account?: User;
}

/**
 * Initializes one mounted account invitation or edit form and delegates validated saves to the owner.
 * @param options - Optional saved non-youth account and save callback.
 * @returns Form controls, validation messages, and submission feedback.
 * @example useAccountModal({ account, onSave }) // edits the supplied staff account
 */
export default function useAccountModal({ onSave, account }: UseAccountModalOptions) {
  const isEdit = account !== undefined;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState,
  } = useForm<AccountFormData>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      firstName: account?.firstName ?? '',
      lastName: account?.lastName ?? '',
      email: account?.email ?? '',
      role: account ? accountSchema.shape.role.parse(account.role) : undefined,
      programIds: account?.programIds ?? [],
    },
  });
  const { errors } = formState;
  const error = errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Delegates the validated account payload to the opening owner's save action.
   * @param data - Validated name, email, role, and selected program IDs from the form.
   * @example onValid(data) // calls onSave for an invitation or update
   */
  const onValid = async (data: AccountFormData) => {
    try {
      await onSave(data);
    } catch (cause) {
      setError('root.submission', {
        message: getErrorMessage(cause, isEdit ? 'Failed to update account' : 'Failed to send invitation'),
      });
    }
  };

  return {
    register,
    control,
    errors,
    submit: handleSubmit(onValid),
    submitStatus,
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    statusMessages: {
      submitting: isEdit ? 'Updating account...' : 'Sending invitation...',
      success: isEdit ? 'Account updated!' : 'Invitation sent!',
      error,
    },
    error,
  };
}
