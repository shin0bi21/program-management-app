import { useController, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

import { setYouthSchema, type SetYouthInput, type YouthProfile } from '../../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { getErrorMessage } from '../../../../../../http/errors';
import { useSchoolReferences } from '../../../../../../common/features/referenceData/hooks/useReferenceData';

export interface UseYouthModalOptions {
  youthData?: YouthProfile;
  inviteYouth?: boolean;
}

const resolveProfile = zodResolver(setYouthSchema.body);

/**
 * Manages the Youth form and submits the whole profile with its addresses and contacts.
 * @param options.youthData - Saved profile to edit; omit it to create a new profile.
 * @param options.inviteYouth - Whether to include the login email.
 * @returns Draft values, field bindings, school choices, validation messages, and validated submission.
 * @example useYouthModal({}) // blank profile form
 */
export default function useYouthModal({ youthData, inviteYouth = false }: UseYouthModalOptions) {
  const form = useForm<z.input<typeof setYouthSchema.body>, unknown, SetYouthInput>({
    resolver: ({ contacts, addresses, email, dateOfBirth, schoolId, ...fields }, context, resolverOptions) => (
      resolveProfile({
        ...fields,
        ...(inviteYouth && email?.trim() && { email }),
        dateOfBirth: dateOfBirth || null,
        ...(schoolId && { schoolId }),
        addresses: addresses?.filter(address => address.id || address.address.trim()) ?? [],
        contacts: contacts?.filter(contact => contact.id || contact.phoneNumber.trim()) ?? [],
      }, context, resolverOptions)
    ),
    defaultValues: {
      firstName: youthData?.firstName ?? '',
      lastName: youthData?.lastName ?? '',
      dateOfBirth: youthData?.dateOfBirth ?? '',
      email: youthData?.account?.email ?? '',
      schoolId: youthData?.schoolId ?? '',
      addresses: youthData?.addresses?.length ? youthData.addresses : [{ address: '' }],
      contacts: youthData?.contacts?.length
        ? youthData.contacts.map(({ id, phoneNumber, type }) => ({ id, phoneNumber: phoneNumber ?? '', type }))
        : [{ phoneNumber: '', type: 'parent' }],
    },
  });
  const { field: schoolIdField } = useController({ control: form.control, name: 'schoolId' });
  const { fields: contacts } = useFieldArray({ control: form.control, name: 'contacts' });
  const schoolsQuery = useSchoolReferences();

  return {
    draft: form.watch(),
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
    contacts,
    schools: schoolsQuery.data ?? [],
    schoolsLoading: schoolsQuery.isLoading,
    schoolsError: schoolsQuery.error ? getErrorMessage(schoolsQuery.error, 'Could not load schools') : undefined,
    selectSchoolId: schoolIdField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
