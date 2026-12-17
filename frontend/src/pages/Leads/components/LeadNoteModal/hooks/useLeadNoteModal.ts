import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import type { ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { LeadNote } from '../../../types';
import { setLeadNoteSchema } from '../../../../../../../backend/src/contracts/outreach/leads/leadNote.schemas';

export interface UseLeadNoteModalOptions {
  note?: LeadNote;
  onSave: (details: LeadNote['details']) => Promise<void>;
}

/**
 * Initializes one follow-up note draft and hands the validated note to its opening owner.
 * @param options - Optional saved note to edit and the owner save callback.
 * @example useLeadNoteModal({ note, onSave }) // submit() calls onSave('Called back; left voicemail')
 */
export default function useLeadNoteModal({
  note,
  onSave,
}: UseLeadNoteModalOptions) {
  const form = useForm({
    resolver: zodResolver(setLeadNoteSchema.body),
    defaultValues: { details: note?.details ?? '' },
  });
  const save = useMutation({ mutationFn: (details: LeadNote['details']) => onSave(details) });

  const action: ModalAction = note ? 'update' : 'add';
  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: note ? 'Saving follow-up note...' : 'Adding follow-up note...',
      error: 'Could not save the follow-up note',
    },
    submit: form.handleSubmit(({ details }) => save.mutate(details)),
  };
}
