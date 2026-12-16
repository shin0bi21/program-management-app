import { useController, useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { getUser } from '../../../../../../auth/storage';

import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';
import { getHoursSessions } from '../api/hoursModal.api';
import type { Hours, HoursCategory, HoursFormTarget } from '../../../types';

type HoursDraft = Pick<Hours, 'staffId' | 'date' | 'type' | 'note'> & {
  sessionId: string;
  programId: string;
  category: HoursCategory | '';
  hours: string;
};

export interface UseHoursModalOptions {
  target: HoursFormTarget;
  onSave: (input: Partial<Hours>) => Promise<void>;
}

/**
 * Owns one mounted Hours draft, its selector choices and save feedback.
 * @param options - Form target and save callback. Add targets default to the signed-in staff member and today's date.
 * @example useHoursModal({ ...options, target: { mode: 'edit', item } }) // initializes the edit draft once
 */
export default function useHoursModal(options: UseHoursModalOptions) {
  const { target, onSave } = options;
  const item = target.mode === 'edit' ? target.item : undefined;
  const context = target.mode === 'add' ? target.context : undefined;
  const type = item?.type ?? context?.type ?? 'regular';
  const { control, register, watch, setValue, handleSubmit, setError, formState } = useForm<HoursDraft>({
    defaultValues: {
      type,

      staffId: item?.staffId ?? context?.staffId ?? getUser()?.id ?? '',
      sessionId: item?.sessionId ?? '',
      programId: item?.programId ?? '',
      category: item?.category ?? '',
      date: item?.date ?? context?.date ?? getDate(),
      hours: item ? String(item.hours) : '',
      note: item?.note ?? '',
    },
  });
  const { field: programIdField } = useController({ control, name: 'programId' });
  const { field: categoryField } = useController({ control, name: 'category' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const sessionsQuery = useQuery({
    queryKey: ['hours-sessions', draft.staffId, draft.date],
    queryFn: ({ signal }) => getHoursSessions(draft.staffId, draft.date, { signal }),
    enabled: draft.type === 'session' && Boolean(draft.staffId) && Boolean(draft.date),
  });
  const sessions = sessionsQuery.data ?? [];

  /**
   * Chooses the staff member and clears a session chosen from the previous staff member's list.
   * @example selectStaffId('staff-2') // draft.sessionId becomes ''
   */
  const selectStaffId = (staffId: string) => {
    setValue('staffId', staffId);
    setValue('sessionId', '');
  };

  /**
   * Chooses a session and moves the entry to that session's date; '' clears the choice.
   * @example selectSessionId('session-1') // draft.date becomes session-1's date
   */
  const selectSessionId = (sessionId: string) => {
    const session = sessions.find(option => option.id === sessionId);
    setValue('sessionId', sessionId);
    if (session) setValue('date', session.date);
  };

  /**
   * Saves a valid entry; an edit sends only the fields that differ from the saved entry.
   * @example await submit() // onSave({ staffId, hours: 2, note: 'Prep', type: 'regular', date, programId, category })
   */
  const submit = handleSubmit(async draft => {
    const validationError = getDraftError(draft);
    if (validationError) {
      setError('root.submission', { message: validationError });
      return;
    }

    const shared = {
      staffId: draft.staffId,
      hours: Number(draft.hours),
      note: draft.note.trim(),
    };
    let input: Partial<Hours>;
    if (draft.type === 'session') {
      input = { ...shared, type: 'session', sessionId: draft.sessionId };
    } else {
      input = {
        ...shared,
        type: 'regular',
        date: draft.date,
        programId: draft.programId,
        category: draft.category as HoursCategory,
      };
    }
    if (item) {
      const changedFields = Object.entries(input).filter(([field, value]) => item[field as keyof Hours] !== value);
      input = Object.fromEntries(changedFields);
    }

    try {
      if (!item || Object.keys(input).length) {
        await onSave(input);
      }
    } catch (cause) {
      setError('root.submission', {
        message: getErrorMessage(
          cause,
          item ? 'Unable to update logged hours' : 'Unable to log hours',
        ),
      });
    }
  });

  const action: ModalAction = item ? 'update' : 'add';
  return {
    draft,
    register,
    sessions,
    sessionsLoading: sessionsQuery.isLoading,
    sessionsError: sessionsQuery.error ? getErrorMessage(sessionsQuery.error, 'Could not load sessions') : undefined,
    submitStatus,
    action,
    statusMessages: {
      submitting: item ? 'Updating logged hours...' : 'Logging hours...',
      error,
    },
    selectStaffId,
    selectSessionId,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    submit,
  };
}

/** Validates the command fields before saving. @example getDraftError(draft) // empty when valid */
function getDraftError(draft: HoursDraft) {
  if (!draft.staffId) return 'Select a staff member.';
  if (draft.type === 'session' && !draft.sessionId) return 'Select a session.';
  if (draft.type === 'regular' && !draft.programId) return 'Select a program.';
  if (draft.type === 'regular' && !draft.category) {
    return 'Select a category.';
  }

  const hours = Number(draft.hours);
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 24) {
    return 'Hours must be between 0.25 and 24.';
  }
  if (!draft.note.trim()) return 'Enter a note.';
  return '';
}
