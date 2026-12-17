import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { createSessionSchema, type SetSessionInput } from '../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import type { Program } from '../../../../Programs/types';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../common/types/session';
import type { SessionModalTarget } from '../../../types';
import { nextSessionDate } from '../../../utils/sessionSchedule';

export interface UseSessionModalOptions {
  target: SessionModalTarget;
  programs: Program[];
  onSave: (input: SetSessionInput, id?: Session['id']) => Promise<void>;
}

/**
 * Initializes one session draft from a saved session or the selected program's defaults.
 * An edit saves without its program ID; a new session saves with the chosen program.
 * @param options - Page-owned programs, active add/edit modal target, and save callback.
 * @example useSessionModal({ target: { mode: 'edit', session }, programs, onSave })
 */
export default function useSessionModal({
  target,
  programs,
  onSave,
}: UseSessionModalOptions) {
  const session = target.mode === 'edit' ? target.session : undefined;
  const contextDate = target.mode === 'add' ? target.context.date : undefined;

  const form = useForm({
    resolver: zodResolver(createSessionSchema.body),
    defaultValues: createSessionDraft(target, programs),
  });
  const save = useMutation({
    mutationFn: ({ programId, description, ...fields }: z.output<typeof createSessionSchema.body>) => (
      onSave({ ...fields, description: description || null, ...(!session && { programId }) }, session?.id)
    ),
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
    form.setValue('date', contextDate ?? nextSessionDate(nextProgram) ?? '');
    form.setValue('startTime', nextProgram.defaultStartTime ?? '');
    form.setValue('endTime', nextProgram.defaultEndTime ?? '');
  };

  const action: ModalAction = session ? 'update' : 'add';
  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: session ? 'Updating session...' : 'Adding session...',
      error: session ? 'Could not update session' : 'Could not add session',
    },
    selectProgramId,
    selectSessionType: sessionTypeField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}

/**
 * Builds the initial form values from a saved session or calendar and program defaults.
 * @param target - Active add/edit modal target.
 * @param programs - Available programs supplying default schedule times.
 * @example createSessionDraft({ mode: 'edit', session }, programs)
 */
function createSessionDraft(target: SessionModalTarget, programs: Program[]) {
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
    date: session?.date ?? date ?? (program ? nextSessionDate(program) : null) ?? '',
    startTime: session?.startTime ?? program?.defaultStartTime ?? '',
    endTime: session?.endTime ?? program?.defaultEndTime ?? '',
    description: session?.description ?? '',
  };
}
