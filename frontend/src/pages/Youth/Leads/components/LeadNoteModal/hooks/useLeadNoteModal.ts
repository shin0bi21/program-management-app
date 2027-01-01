import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { setLeadNoteSchema, type LeadNote } from '../../../../../../../../backend/src/features/outreach/leads/notes/contracts/leadNote.schemas';

export interface UseLeadNoteModalOptions {
  note?: LeadNote;
}

/**
 * Initializes and validates the mounted follow-up note draft.
 * @example useLeadNoteModal({ note }) // starts with the saved note text
 */
export default function useLeadNoteModal({ note }: UseLeadNoteModalOptions) {
  const form = useForm({
    resolver: zodResolver(setLeadNoteSchema.body),
    defaultValues: { details: note?.details ?? '' },
  });
  return {
    register: form.register,
    errors: form.formState.errors,
    handleSubmit: form.handleSubmit,
  };
}
