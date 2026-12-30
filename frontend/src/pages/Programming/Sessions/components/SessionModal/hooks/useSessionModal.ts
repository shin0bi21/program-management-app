import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setSessionSchema, type Session, type SessionReferenceData, type SetSessionInput } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';

export interface UseSessionModalOptions {
  session?: Session;
  context?: Partial<Pick<Session, 'programId' | 'date'>>;
  programs: SessionReferenceData['programs'];
}

/**
 * Initializes and validates a session draft using the saved session, or calendar context and program defaults.
 * @param options - Saved session when editing, calendar context when adding, and the loaded programs.
 * @example useSessionModal({ session, programs }) // edits the saved session
 */
export default function useSessionModal({ session, context, programs }: UseSessionModalOptions) {
  const program = programs.find(candidate => candidate.id === context?.programId);
  const form = useForm<SetSessionInput>({
    resolver: zodResolver(setSessionSchema.body),
    defaultValues: {
      programId: session?.programId ?? context?.programId ?? '',
      sessionType: session?.sessionType,
      title: session?.title ?? '',
      date: session?.date ?? context?.date ?? program?.nextSessionDate ?? '',
      startTime: session?.startTime ?? program?.defaultStartTime ?? '',
      endTime: session?.endTime ?? program?.defaultEndTime ?? '',
      description: session?.description ?? '',
    },
  });
  const { field: sessionTypeField } = useController({ control: form.control, name: 'sessionType' });
  const draft = form.watch();

  /**
   * Chooses a program and applies its scheduling defaults while preserving a calendar or manually entered date.
   * @example selectProgramId('program-2') // updates the program and its default times
   */
  const selectProgramId = (id: string) => {
    if (session || id === draft.programId) return;
    const nextProgram = programs.find(candidate => candidate.id === id);
    if (!nextProgram) return;

    form.setValue('programId', id);
    if (!context?.date && !form.getFieldState('date').isDirty) {
      form.setValue('date', nextProgram.nextSessionDate ?? '');
    }
    form.setValue('startTime', nextProgram.defaultStartTime ?? '');
    form.setValue('endTime', nextProgram.defaultEndTime ?? '');
  };

  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    selectProgramId,
    selectSessionType: sessionTypeField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
