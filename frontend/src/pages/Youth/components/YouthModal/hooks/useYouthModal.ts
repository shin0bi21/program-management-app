import { useController, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { setYouthContactsSchema, setYouthSchema, type SetYouthContactsInput, type SetYouthInput } from '../../../../../../../backend/src/contracts/youth/youth.schemas';
import { getErrorMessage } from '../../../../../http/errors';
import { useSchoolReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { YouthProfile } from '../../../types';

/**
 * Editor mode and the opening owner's save action. Full mode saves the profile with its
 * addresses and contacts (including the login email when inviting); contact mode saves only contacts.
 * Each save persists and reconciles the page, rejecting when the save fails.
 */
export type UseYouthModalOptions = { youthData?: YouthProfile } & (
  | { mode?: 'full'; inviteYouth?: boolean; onSave: (input: SetYouthInput) => Promise<void> }
  | { mode: 'contact'; onSave: (contacts: SetYouthContactsInput['contacts']) => Promise<void> }
);

const resolveProfile = zodResolver(setYouthSchema.body);
const resolveContacts = zodResolver(setYouthContactsSchema.body);

/**
 * Manages the Youth form and submits either the whole profile or just its contacts through the opening owner.
 * @param options.youthData - Saved profile to edit; omit it to create a new profile.
 * @param options - Editor mode, optional invitation, and the matching save action.
 * @returns Draft values, field bindings, school choices, validation messages, and the save mutation.
 * @example useYouthModal({ onSave: actions.youthModal.save }) // new profile form
 */
export default function useYouthModal(options: UseYouthModalOptions) {
  const { youthData } = options;
  const contactOnly = options.mode === 'contact';
  const form = useForm<z.input<typeof setYouthSchema.body>, unknown, SetYouthInput | SetYouthContactsInput>({
    resolver: ({ contacts, addresses, email, dateOfBirth, schoolId, ...fields }, context, resolverOptions) => {
      const submittedContacts = contacts?.filter(contact => contact.id || contact.phoneNumber.trim()) ?? [];
      if (contactOnly) return resolveContacts({ contacts: submittedContacts }, context, { ...resolverOptions, names: ['contacts'] });

      return resolveProfile({
        ...fields,
        ...(options.inviteYouth && email?.trim() && { email }),
        dateOfBirth: dateOfBirth || null,
        ...(schoolId && { schoolId }),
        addresses: addresses?.filter(address => address.id || address.address.trim()) ?? [],
        contacts: submittedContacts,
      }, context, resolverOptions);
    },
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

  const save = useMutation({
    mutationFn: async (data: SetYouthInput | SetYouthContactsInput) => {
      if (options.mode === 'contact') return options.onSave(data.contacts ?? []);
      if ('firstName' in data) return options.onSave(data);
    },
  });

  let pending = youthData ? 'Updating youth profile...' : 'Creating youth profile...';
  if (contactOnly) pending = 'Saving primary contact...';

  const action: ModalAction = youthData || contactOnly ? 'update' : 'add';
  return {
    draft: form.watch(),
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
    contacts,
    schools: schoolsQuery.data ?? [],
    schoolsLoading: schoolsQuery.isLoading,
    schoolsError: schoolsQuery.error ? getErrorMessage(schoolsQuery.error, 'Could not load schools') : undefined,
    save,
    action,
    statusMessages: {
      pending,
      error: youthData ? 'Failed to update youth profile' : 'Failed to create youth profile',
    },
    selectSchoolId: schoolIdField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
