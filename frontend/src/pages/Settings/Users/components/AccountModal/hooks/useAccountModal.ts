import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import { setAccountSchema, staffRoleSchema, type SetAccountInput } from '../../../../../../../../backend/src/contracts/settings/accounts/account.schemas';
import { getErrorMessage } from '../../../../../../http/errors';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { useProgramReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import type { User } from '../../../types';

export interface UseAccountModalOptions {
  onSave: (data: SetAccountInput) => Promise<void>;
  account?: User;
}

/**
 * Initializes one mounted account invitation or edit form, loads assignable programs,
 * and hands the validated account to the owner's save.
 * @param options - Optional saved non-youth account and save callback.
 * @returns Draft values, field bindings, program choices, validation messages, and the save mutation.
 * @example useAccountModal({ account, onSave }) // edits the supplied staff account
 */
export default function useAccountModal({ onSave, account }: UseAccountModalOptions) {
  const form = useForm({
    resolver: zodResolver(setAccountSchema.body),
    defaultValues: {
      firstName: account?.firstName ?? '',
      lastName: account?.lastName ?? '',
      email: account?.email ?? '',
      role: staffRoleSchema.parse(account?.role ?? 'staff'),
      programIds: account?.programIds ?? [],
    },
  });
  const save = useMutation({ mutationFn: (input: SetAccountInput) => onSave(input) });
  const { field: roleField } = useController({ control: form.control, name: 'role' });
  const { field: programIdsField } = useController({ control: form.control, name: 'programIds' });
  const programsQuery = useProgramReferences();

  const action: ModalAction = account ? 'update' : 'add';
  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    programs: programsQuery.data ?? [],
    programsLoading: programsQuery.isLoading,
    programsError: programsQuery.error ? getErrorMessage(programsQuery.error, 'Could not load programs') : undefined,
    save,
    action,
    statusMessages: {
      pending: account ? 'Updating account...' : 'Sending invitation...',
      success: account ? undefined : 'Invitation sent!',
      error: account ? 'Failed to update account' : 'Failed to send invitation',
    },
    selectRole: roleField.onChange,
    selectProgramIds: programIdsField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
