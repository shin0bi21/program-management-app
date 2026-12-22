import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setYouthProfileNoteSchema, type SetYouthProfileNoteInput } from '../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';

import type { ProfileNoteModalProps } from '../ProfileNoteModal';

/** Initializes the profile note draft for validation. */
export default function useProfileNoteModal({ note }: Pick<ProfileNoteModalProps, 'note'>) {
  const form = useForm<SetYouthProfileNoteInput>({
    resolver: zodResolver(setYouthProfileNoteSchema.body),
    defaultValues: {
      category: note?.category,
      details: note?.details ?? '',
    },
  });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    selectCategory: categoryField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
