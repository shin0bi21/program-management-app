import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setYouthProfileNoteSchema, type SetYouthProfileNoteInput, type YouthProfileNote } from '../../../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import useProfileNoteCategories from '../../useProfileNoteCategories';

export interface UseProfileNoteModalOptions {
  note?: YouthProfileNote;
}

/** Initializes the profile note draft for validation. */
export default function useProfileNoteModal({ note }: UseProfileNoteModalOptions) {
  const form = useForm<SetYouthProfileNoteInput>({
    resolver: zodResolver(setYouthProfileNoteSchema.body),
    defaultValues: {
      category: note?.category,
      details: note?.details ?? '',
    },
  });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });
  const categoriesQuery = useProfileNoteCategories();

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    categoryOptions: categoriesQuery.data?.categories ?? [],
    selectCategory: categoryField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
