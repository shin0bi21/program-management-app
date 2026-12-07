import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { getUser } from '../../../../../../auth/storage';

import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';
import { getHoursSessions } from '../api/hoursModal.api';
import type {
  Hours,
  HoursCategory,
  HoursFormTarget,
  SaveHoursHandler,
} from '../../../types';

type HoursDraft = Pick<Hours, 'staffId' | 'date' | 'type' | 'note'> & {
  sessionId: string;
  programId: string;
  category: HoursCategory | '';
  hours: string;
};

export interface UseHoursModalOptions {
  target: HoursFormTarget;
  onSave: SaveHoursHandler;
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
  const { register, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<HoursDraft>({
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
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const sessionQuery = useQuery({
    queryKey: ['hours-sessions', draft.staffId, draft.date],
    queryFn: ({ signal }) => getHoursSessions(draft.staffId, draft.date, { signal }),
    enabled: draft.type === 'session' && Boolean(draft.staffId) && Boolean(draft.date),
  });
  const sessionOptions = sessionQuery.data ?? [];

  const selectStaff = (staffId: string) => {
    setValue('staffId', staffId);
    setValue('sessionId', '');
  };
  const selectSession = (sessionId: string) => {
    const session = sessionOptions.find(option => option.id === sessionId);
    setValue('sessionId', sessionId);
    if (session) setValue('date', session.date);
  };
  const updateDate = (date: string) => {
    setValue('date', date);
    if (getValues('type') === 'session') setValue('sessionId', '');
  };

  // Submission boundary.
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

  return {
    draft,
    register,
    setValue,
    sessionOptions,
    sessionsLoading: sessionQuery.isLoading,
    sessionsError: sessionQuery.error ? 'Unable to load sessions' : undefined,
    submitStatus,
    error,
    selectStaff,
    selectSession,
    updateDate,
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
