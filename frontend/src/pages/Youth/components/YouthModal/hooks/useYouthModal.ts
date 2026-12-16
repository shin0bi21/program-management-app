import { useController, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { SetYouthContactInput, SetYouthInput } from '../../../api/youth.api';
import { getErrorMessage } from '../../../../../http/errors';
import { useSchoolReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import { youthSchema, youthContactSchema, type YouthFormData } from '../youthSchema';
import type { YouthProfile } from '../../../types';

/**
 * Editor mode and the opening owner's save action. Full mode saves the profile with its
 * addresses and contacts (including the login email when inviting); contact mode saves only contacts.
 * Each save persists and reconciles the page, rejecting when the save fails.
 */
export type UseYouthModalOptions = { youthData?: YouthProfile } & (
  | { mode?: 'full'; inviteYouth?: boolean; onSave: (input: SetYouthInput) => Promise<void> }
  | { mode: 'contact'; onSave: (contacts: SetYouthContactInput[]) => Promise<void> }
);

/**
 * Manages the Youth form and submits either the whole profile or just its contacts through the opening owner.
 * @param options.youthData - Saved profile to edit; omit it to create a new profile.
 * @param options - Editor mode, optional invitation, and the matching save action.
 * @returns Draft values, field bindings, school choices, validation messages, and save status.
 * @example useYouthModal({ onSave: actions.youthModal.save }) // new profile form
 */
export default function useYouthModal(options: UseYouthModalOptions) {
  const { youthData } = options;
  const contactOnly = options.mode === 'contact';
  const { control, register, handleSubmit, setError, watch, formState } = useForm<YouthFormData>({
    resolver: zodResolver(contactOnly ? youthContactSchema : youthSchema),
    defaultValues: {
      firstName: youthData?.firstName ?? '',
      lastName: youthData?.lastName ?? '',
      dateOfBirth: youthData?.dateOfBirth ?? '',
      email: youthData?.account?.email ?? '',
      schoolId: youthData?.schoolId ?? '',
      addresses: youthData?.addresses?.length ? youthData.addresses : [{ address: '' }],
      contacts: youthData?.contacts?.length
        ? youthData.contacts.map(({ id, phoneNumber, type }) => ({ id, phoneNumber: phoneNumber ?? '', type }))
        : [{ id: '', phoneNumber: '', type: 'parent' }],
    },
  });
  const { field: schoolIdField } = useController({ control, name: 'schoolId' });
  const { fields: contacts } = useFieldArray({ control, name: 'contacts' });
  const { errors } = formState;
  const error = errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  const { data: schools = [], isLoading: schoolsLoading, error: schoolError } = useSchoolReferences();
  const schoolsError = schoolError ? getErrorMessage(schoolError, 'Could not load schools') : '';

  /**
   * Normalizes the validated form and submits it through the opening owner.
   * Contact mode submits only the contacts.
   * @example await submit() // calls onSave with the normalized profile input
   */
  const submit = handleSubmit(async data => {
    const normalizedContacts = data.contacts.map(contact => ({
      ...contact,
      phoneNumber: contact.phoneNumber.trim(),
    }));
    const missingPhoneIndex = normalizedContacts.findIndex(contact => contact.id && !contact.phoneNumber);
    if (missingPhoneIndex !== -1) {
      setError('root.submission', { message: `Contact ${missingPhoneIndex + 1}: Phone number is required` });
      return;
    }

    const contacts: SetYouthContactInput[] = normalizedContacts
      .filter(contact => contact.phoneNumber)
      .map(({ id, phoneNumber, type }) => ({
        ...(id && { id }),
        phoneNumber,
        type,
      }));

    try {
      if (options.mode === 'contact') {
        await options.onSave(contacts);
      } else {
        await options.onSave({
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          ...(options.inviteYouth && data.email && { email: data.email.trim() }),
          dateOfBirth: data.dateOfBirth || null,
          ...(data.schoolId && { schoolId: data.schoolId }),
          addresses: data.addresses
            .filter(address => address.address)
            .map(address => ({
              ...(address.id && { id: address.id }),
              address: address.address,
            })),
          contacts,
        });
      }
    } catch (error: unknown) {
      setError('root.submission', { message: getErrorMessage(error, youthData ? 'Failed to update youth profile' : 'Failed to create youth profile') });
    }
  });

  let submitting = youthData ? 'Updating youth profile...' : 'Creating youth profile...';
  if (contactOnly) submitting = 'Saving primary contact...';

  const action: ModalAction = youthData || contactOnly ? 'update' : 'add';
  return {
    draft,
    register,
    control,
    errors,
    contacts,
    schools,
    schoolsLoading,
    schoolsError,
    submitStatus,
    action,
    statusMessages: { submitting, error },
    selectSchoolId: schoolIdField.onChange,
    submit,
  };
}
