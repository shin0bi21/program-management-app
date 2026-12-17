import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import type { ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { YouthProfileNote } from '../../../types';
import { setYouthProfileNoteSchema, type SetYouthProfileNoteInput } from '../../../../../../../backend/src/contracts/youth/youthProfileNote.schemas';

export interface UseProfileNoteModalOptions {
  note?: YouthProfileNote;
  /** Persists the note for the editor's youth and reconciles the page; rejects when the save fails. */
  onSave: (input: SetYouthProfileNoteInput) => Promise<void>;
}

/**
 * Owns one mounted profile-note draft and hands the validated note to the opening owner.
 * @param options - Optional saved note and save action.
 * @example useProfileNoteModal({ note, onSave }) // submit() calls onSave({ category: 'general', details: 'Met with family' })
 */
export default function useProfileNoteModal({
  note,
  onSave,
}: UseProfileNoteModalOptions) {
  const form = useForm<SetYouthProfileNoteInput>({
    resolver: zodResolver(setYouthProfileNoteSchema.body),
    defaultValues: {
      category: note?.category,
      details: note?.details ?? '',
    },
  });
  const save = useMutation({ mutationFn: (input: SetYouthProfileNoteInput) => onSave(input) });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });

  const action: ModalAction = note ? 'update' : 'add';
  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: 'Saving note...',
      error: 'Failed to save profile note',
    },
    selectCategory: categoryField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
