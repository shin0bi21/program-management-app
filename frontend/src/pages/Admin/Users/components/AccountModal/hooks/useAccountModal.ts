import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setAccountSchema, staffRoleSchema, type SetAccountInput, type Account } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { getErrorMessage } from '../../../../../../http/errors';
import { useProgramReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import useAccountReferences from '../../../hooks/data/useAccountReferences';

const STAFF_ROLE_IDS = new Set<string>(staffRoleSchema.options);

export interface UseAccountModalOptions {
  onSave: (data: SetAccountInput) => Promise<void>;
  account?: Account;
}

/**
 * Initializes one mounted account invitation or edit form, loads assignable youth and internal programs,
 * and hands the validated account to the owner's save.
 * @param options - Optional saved non-youth account and save callback.
 * @returns Draft values, field bindings, program choices, validation messages, and validated submission.
 * @example useAccountModal({ account, onSave }) // edits the supplied staff account
 */
export default function useAccountModal({ account }: UseAccountModalOptions) {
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
  const { field: roleField } = useController({ control: form.control, name: 'role' });
  const { field: programIdsField } = useController({ control: form.control, name: 'programIds' });
  const programsQuery = useProgramReferences({ includeInternal: true });
  const accountReferences = useAccountReferences();
  const roleOptions = (accountReferences.data?.roles ?? [])
    .filter(option => STAFF_ROLE_IDS.has(option.id))
    .map(option => ({ id: option.id, label: option.name }));

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    roleOptions,
    programs: programsQuery.data ?? [],
    programsLoading: programsQuery.isLoading,
    programsError: programsQuery.error ? getErrorMessage(programsQuery.error, 'Could not load programs') : undefined,
    selectRole: roleField.onChange,
    selectProgramIds: programIdsField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
