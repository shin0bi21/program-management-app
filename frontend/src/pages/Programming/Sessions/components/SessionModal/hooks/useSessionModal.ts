import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { createSessionSchema, type CreateSessionInput, type SessionReferenceData } from '../../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import type { SessionModalTarget } from '../SessionModal';

export interface UseSessionModalOptions {
  target: SessionModalTarget;
  programs: SessionReferenceData['programs'];
}

/**
 * Initializes one session draft from a saved session or the selected program's defaults.
 * An edit saves without its program ID; a new session saves with the chosen program.
 * @param options - Page-owned programs, active add/edit modal target.
 * @example useSessionModal({ target: { mode: 'edit', session }, programs })
 */
export default function useSessionModal({
  target,
  programs,
}: UseSessionModalOptions) {
  const session = target.mode === 'edit' ? target.session : undefined;
  const contextDate = target.mode === 'add' ? target.context.date : undefined;

  const form = useForm<CreateSessionInput>({
    resolver: zodResolver(createSessionSchema.body),
    defaultValues: createSessionDraft(target, programs),
  });
  const { field: sessionTypeField } = useController({ control: form.control, name: 'sessionType' });
  const draft = form.watch();

  /**
   * Chooses the program for a new session and applies its next date and default times.
   * The calendar's date wins over the program's next date; an edit keeps its saved program.
   * @example selectProgramId('program-2') // date, startTime, and endTime follow program-2's defaults
   */
  const selectProgramId = (id: string) => {
    if (session || id === draft.programId) return;
    const nextProgram = programs.find(candidate => candidate.id === id);
    if (!nextProgram) return;

    form.setValue('programId', id);
    form.setValue('date', contextDate ?? nextProgram.nextSessionDate ?? '');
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

/**
 * Builds the initial form values from a saved session or calendar and program defaults.
 * @param target - Active add/edit modal target.
 * @param programs - Available programs supplying default schedule times.
 * @example createSessionDraft({ mode: 'edit', session }, programs)
 */
function createSessionDraft(target: SessionModalTarget, programs: UseSessionModalOptions['programs']) {
  const session = target.mode === 'edit' ? target.session : undefined;
  const programId = target.mode === 'add' ? target.context.programId : undefined;
  const date = target.mode === 'add' ? target.context.date : undefined;
  const program = target.mode === 'add'
    ? programs.find(candidate => candidate.id === programId)
    : undefined;

  return {
    programId: session?.programId ?? programId ?? '',
    sessionType: session?.sessionType,
    title: session?.title ?? '',
    date: session?.date ?? date ?? program?.nextSessionDate ?? '',
    startTime: session?.startTime ?? program?.defaultStartTime ?? '',
    endTime: session?.endTime ?? program?.defaultEndTime ?? '',
    description: session?.description ?? '',
  };
}
