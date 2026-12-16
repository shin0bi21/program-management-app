import { useController, useForm } from 'react-hook-form';
import type { Program } from '../../../../Programs/types';
import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import type { SetSessionInput } from '../../../api/sessions.api';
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

  const { control, register, watch, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: createSessionDraft(target, programs),
  });
  const { field: sessionTypeField } = useController({ control, name: 'sessionType' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  /**
   * Chooses the program for a new session and applies its next date and default times.
   * The calendar's date wins over the program's next date; an edit keeps its saved program.
   * @example selectProgramId('program-2') // date, startTime, and endTime follow program-2's defaults
   */
  const selectProgramId = (id: string) => {
    if (session || id === draft.programId) return;
    const nextProgram = programs.find(candidate => candidate.id === id);
    if (!nextProgram) return;

    setValue('programId', id);
    setValue('date', contextDate ?? nextSessionDate(nextProgram) ?? '');
    setValue('startTime', nextProgram.defaultStartTime ?? '');
    setValue('endTime', nextProgram.defaultEndTime ?? '');
  };

  /**
   * Saves trimmed session fields once a program, title, and type are set and the times are ordered.
   * @example await submit() // onSave({ sessionType: 'Regular', title: 'Workshop', ... , programId }, undefined)
   */
  const submit = handleSubmit(async draft => {
    if (!session && !programs.some(candidate => candidate.id === draft.programId)) {
      setError('root.submission', { message: 'Select a program.' });
      return;
    }
    if (!draft.sessionType) {
      setError('root.submission', { message: 'Select a session type.' });
      return;
    }
    if (!draft.title.trim()) {
      setError('root.submission', { message: 'Enter a session title.' });
      return;
    }
    if (draft.startTime && draft.endTime && draft.endTime <= draft.startTime) {
      setError('root.submission', { message: 'End time must be after start time.' });
      return;
    }

    try {
      const fields = {
        sessionType: draft.sessionType,
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        date: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
      };
      await onSave(session ? fields : { ...fields, programId: draft.programId }, session?.id);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, session ? 'Could not update session' : 'Could not add session') });
    }
  });

  const action: ModalAction = session ? 'update' : 'add';
  return {
    draft,
    register,
    submitStatus,
    action,
    statusMessages: {
      submitting: session ? 'Updating session...' : 'Adding session...',
      error,
    },
    selectProgramId,
    selectSessionType: sessionTypeField.onChange,
    submit,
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
  const sessionType: Session['sessionType'] | '' = session?.sessionType ?? '';

  return {
    programId: session?.programId ?? programId ?? '',
    sessionType,
    title: session?.title ?? '',
    date: session?.date ?? date ?? (program ? nextSessionDate(program) : null) ?? '',
    startTime: session?.startTime ?? program?.defaultStartTime ?? '',
    endTime: session?.endTime ?? program?.defaultEndTime ?? '',
    description: session?.description ?? '',
  };
}
