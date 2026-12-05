import { useForm } from 'react-hook-form';

import type { Program, ProgramModalTarget, ProgramSaveInput, ProgramWeekday } from '../../../types';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';

interface ProgramDraft {
  title: string;
  description: string;
  minAge: string;
  maxAge: string;
  defaultDayOfWeek: ProgramWeekday | '';
  defaultStartTime: string;
  defaultEndTime: string;
  timezone: Program['timezone'];
  enrollmentRequired: boolean;
}

export interface UseProgramModalOptions {
  target: ProgramModalTarget;
  onSave: (data: ProgramSaveInput) => Promise<void>;
}

type ParsedAges =
  | { error: string }
  | { minAge: number | null; maxAge: number | null };

/**
 * Owns one mounted program editor and delegates validated saves to the page owner.
 * @param options - Active add/edit target and save callback.
 * @example useProgramModal({ target: { mode: 'add' }, onSave }) // empty new-program draft
 */
export default function useProgramModal({ target, onSave }: UseProgramModalOptions) {
  const program = target.mode === 'edit' ? target.program : null;
  const { register, watch, setValue, handleSubmit, setError, formState } = useForm<ProgramDraft>({
    defaultValues: {
      title: program?.title ?? '',
      description: program?.description ?? '',
      minAge: program?.minAge == null ? '' : String(program.minAge),
      maxAge: program?.maxAge == null ? '' : String(program.maxAge),
      defaultDayOfWeek: program?.defaultDayOfWeek ?? '',
      defaultStartTime: program?.defaultStartTime ?? '',
      defaultEndTime: program?.defaultEndTime ?? '',
      timezone: program?.timezone ?? 'America/Toronto',
      enrollmentRequired: program?.enrollmentRequired ?? false,
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  const submit = handleSubmit(async values => {
    const title = values.title.trim();
    if (!title) {
      setError('root.submission', { message: 'Program title is required.' });
      return;
    }

    const ages = parseAges(values);
    if ('error' in ages) {
      setError('root.submission', { message: ages.error });
      return;
    }
    const defaults = [values.defaultDayOfWeek, values.defaultStartTime, values.defaultEndTime];
    if (defaults.some(Boolean) && !defaults.every(Boolean)) {
      setError('root.submission', { message: 'Set the default day, start time, and end time, or leave all three blank.' });
      return;
    }
    if (values.defaultStartTime && values.defaultEndTime <= values.defaultStartTime) {
      setError('root.submission', { message: 'Default end time must be after the start time.' });
      return;
    }

    try {
      await onSave({
        title,
        description: values.description.trim() || null,
        enrollmentRequired: values.enrollmentRequired,
        minAge: ages.minAge,
        maxAge: ages.maxAge,
        defaultDayOfWeek: values.defaultDayOfWeek || null,
        defaultStartTime: values.defaultStartTime || null,
        defaultEndTime: values.defaultEndTime || null,
        timezone: values.timezone,
      });
    } catch (cause) {
      setError('root.submission', {
        message: getErrorMessage(
          cause,
          program ? 'Could not update program' : 'Could not create program',
        ),
      });
    }
  });

  return {
    draft,
    register,
    submitStatus,
    statusMessages: {
      submitting: program ? `Updating ${draft.title.trim()}...` : `Adding ${draft.title.trim()}...`,
      success: program ? 'Program updated successfully.' : 'Program added successfully.',
      error,
    },
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    setValue,
    submit,
  };
}

/** Validates the optional paired age limits as whole years from zero through thirty. @example parseAges({ minAge: '', maxAge: '' }) */
function parseAges(draft: Pick<ProgramDraft, 'minAge' | 'maxAge'>): ParsedAges {
  const hasMinAge = draft.minAge !== '';
  const hasMaxAge = draft.maxAge !== '';
  if (hasMinAge !== hasMaxAge) {
    return { error: 'Minimum and maximum age must both be provided.' };
  }
  if (!hasMinAge) return { minAge: null, maxAge: null };

  const minAge = Number(draft.minAge);
  const maxAge = Number(draft.maxAge);
  if (
    !Number.isInteger(minAge)
    || !Number.isInteger(maxAge)
    || minAge < 0
    || minAge > 30
    || maxAge < 0
    || maxAge > 30
  ) {
    return { error: 'Ages must be whole numbers from 0 to 30.' };
  }
  if (minAge > maxAge) {
    return { error: 'Minimum age cannot be greater than maximum age.' };
  }
  return { minAge, maxAge };
}
