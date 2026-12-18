import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import type { ModalAction } from '../../../components/Modal/submitStatus';
import { setSchoolSchema, type SetSchoolInput } from '../../../../../../backend/src/features/youth/contracts/school.schemas';
import type { SchoolReference } from '../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';

export interface UseSchoolFormOptions {
  school?: SchoolReference;
  onSave: (name: SchoolReference['name']) => Promise<void>;
}

/**
 * Owns the mounted school name draft and hands the validated name to the owner's save.
 * @param options - Saved school when renaming, and the owner's save.
 * @example useSchoolForm({ school, onSave }) // starts from the saved name
 */
export default function useSchoolForm({ school, onSave }: UseSchoolFormOptions) {
  const form = useForm({
    resolver: zodResolver(setSchoolSchema.body),
    defaultValues: { name: school?.name ?? '' },
  });
  const save = useMutation({ mutationFn: ({ name }: SetSchoolInput) => onSave(name) });

  const action: ModalAction = school ? 'update' : 'add';
  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: { pending: 'Saving school...', error: 'Failed to save school' },
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
