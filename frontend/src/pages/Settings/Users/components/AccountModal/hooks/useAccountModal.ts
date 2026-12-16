import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getErrorMessage } from '../../../../../../http/errors';
import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { useProgramReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import type { User } from '../../../types';
import { accountSchema, type AccountFormData } from '../accountSchema';

export interface UseAccountModalOptions {
  onSave: (data: Partial<User>) => Promise<void>;
  account?: User;
}

/**
 * Initializes one mounted account invitation or edit form, loads assignable programs,
 * and delegates validated saves to the owner.
 * @param options - Optional saved non-youth account and save callback.
 * @returns Draft values, field bindings, program choices, validation messages, and submission feedback.
 * @example useAccountModal({ account, onSave }) // edits the supplied staff account
 */
export default function useAccountModal({ onSave, account }: UseAccountModalOptions) {
  const { control, register, watch, handleSubmit, setError, formState } = useForm<AccountFormData>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      firstName: account?.firstName ?? '',
      lastName: account?.lastName ?? '',
      email: account?.email ?? '',
      role: account ? accountSchema.shape.role.parse(account.role) : undefined,
      programIds: account?.programIds ?? [],
    },
  });
  const { field: roleField } = useController({ control, name: 'role' });
  const { field: programIdsField } = useController({ control, name: 'programIds' });
  const { errors } = formState;
  const error = errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  const programsQuery = useProgramReferences();

  /**
   * Delegates the validated account payload to the opening owner's save action.
   * @example await submit() // calls onSave for an invitation or update
   */
  const submit = handleSubmit(async data => {
    try {
      await onSave(data);
    } catch (cause) {
      setError('root.submission', {
        message: getErrorMessage(cause, account ? 'Failed to update account' : 'Failed to send invitation'),
      });
    }
  });

  const action: ModalAction = account ? 'update' : 'add';
  return {
    draft,
    register,
    errors,
    programs: programsQuery.data ?? [],
    programsLoading: programsQuery.isLoading,
    programsError: programsQuery.error ? getErrorMessage(programsQuery.error, 'Could not load programs') : undefined,
    submitStatus,
    action,
    statusMessages: {
      submitting: account ? 'Updating account...' : 'Sending invitation...',
      success: account ? undefined : 'Invitation sent!',
      error,
    },
    selectRole: roleField.onChange,
    selectProgramIds: programIdsField.onChange,
    submit,
  };
}
