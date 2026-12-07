import { useForm } from 'react-hook-form';
import type { Program } from '../../../../Programs/types';
import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import type { SetSessionInput } from '../../../api/sessions.api';
import type { Session } from '../../../../../../common/types/session';
import type { SessionModalState } from '../../../types';
import { nextSessionDate } from '../../../utils/sessionSchedule';

type ActiveSessionModalTarget = Exclude<SessionModalState, null>;

export interface SessionModalOptions {
  target: ActiveSessionModalTarget;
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
}: SessionModalOptions) {
  const session = target.mode === 'edit' ? target.session : undefined;
  const contextDate = target.mode === 'add' ? target.context.date : undefined;

  const { register, watch, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: createSessionDraft(target, programs),
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const program = programs.find(candidate => candidate.id === draft.programId);

  const selectProgram = (id: string) => {
    if (session || id === draft.programId) return;
    const nextProgram = programs.find(candidate => candidate.id === id);
    if (!nextProgram) return;

    setValue('programId', id);
    setValue('date', contextDate ?? nextSessionDate(nextProgram) ?? '');
    setValue('startTime', nextProgram.defaultStartTime ?? '');
    setValue('endTime', nextProgram.defaultEndTime ?? '');
  };

  const submit = handleSubmit(async draft => {
    const program = programs.find(candidate => candidate.id === draft.programId);
    if ((!session && !program) || !draft.title.trim() || !draft.sessionType) {
      setError('root.submission', { type: 'blocked' });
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
    program,
    draft,
    register,
    setValue,
    selectProgram,
    submitStatus,
    action,
    statusMessages: {
      submitting: session ? 'Updating session...' : 'Adding session...',
      error,
    },
    submit,
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
  };
}

/**
 * Builds the initial form values from a saved session or calendar and program defaults.
 * @param target - Active add/edit modal target.
 * @param programs - Available programs supplying default schedule times.
 * @example createSessionDraft({ mode: 'edit', session }, programs)
 */
function createSessionDraft(target: ActiveSessionModalTarget, programs: Program[]) {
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
