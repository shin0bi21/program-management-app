import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { inviteAccount, updateAccount } from '../../../api/accounts.api';
import { getErrorMessage } from '../../../../../../http/errors';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { User } from '../../../types';
import { accountSchema, type AccountFormData } from '../accountSchema';

interface AccountModalControllerProps {
  onSuccess: (account: User) => void;
  account?: User;
}

/**
 * Initializes one mounted account invitation or edit form and saves validated fields.
 * @param props.account - Saved non-youth account to edit; omit it to invite staff.
 * @param props.onSuccess - Receives the authoritative account returned after saving.
 * @returns Form controls, validation messages, and submission feedback.
 * @example useAccountModal({ account, onSuccess }) // edits the supplied staff account
 */
export function useAccountModal({ onSuccess, account }: AccountModalControllerProps) {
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
   * Saves the form and reports the account returned by the server.
   * @param data - Validated name, email, role, and selected program IDs from the form.
   * @example onValid(data) // calls onSuccess after an invitation or update
   */
  const onValid = async (data: AccountFormData) => {
    let savedAccount: User;
    try {
      const payload = {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email.trim(),
        role: data.role,
        programIds: data.programIds,
      };
      savedAccount = account
        ? await updateAccount({ id: account.id, ...payload })
        : await inviteAccount(payload);
    } catch (error) {
      setError('root.submission', { message: getErrorMessage(error, account ? 'Failed to update account' : 'Failed to send invitation') });
      return;
    }

    onSuccess(savedAccount);
  };

  return {
    register,
    control,
    errors,
    onSubmit: handleSubmit(onValid),
    submitStatus,
    error,
  };
}
