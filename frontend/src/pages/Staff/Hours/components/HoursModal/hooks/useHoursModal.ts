import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { z } from 'zod';

import { hoursFormSchema, type SetHoursInput, type Hours } from '../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import { getUser } from '../../../../../../auth/storage';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';
import { getHoursSessions } from '../api/hoursModal.api';
import type { HoursFormTarget } from '../../../types';

export interface UseHoursModalOptions {
  target: HoursFormTarget;
  onSave: (input: SetHoursInput) => Promise<void>;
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
  const form = useForm({
    resolver: zodResolver(hoursFormSchema),
    defaultValues: {
      type: item?.type ?? context?.type ?? 'regular',
      staffId: item?.staffId ?? context?.staffId ?? getUser()?.id ?? '',
      sessionId: item?.sessionId ?? '',
      programId: item?.programId ?? '',
      category: item?.category,
      date: item?.date ?? context?.date ?? getDate(),
      hours: item?.hours,
      note: item?.note ?? '',
    },
  });
  const { field: programIdField } = useController({ control: form.control, name: 'programId' });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });
  const draft = form.watch();
  const { staffId = '', date = '' } = draft;
  const sessionsQuery = useQuery({
    queryKey: ['hours-sessions', staffId, date],
    queryFn: ({ signal }) => getHoursSessions(staffId, date, { signal }),
    enabled: draft.type === 'session' && Boolean(staffId) && Boolean(date),
  });
  const sessions = sessionsQuery.data ?? [];

  /** Saves the entry's source fields; an edit sends only the fields that differ from the saved entry. */
  const save = useMutation({
    mutationFn: async (payload: z.output<typeof hoursFormSchema>) => {
      let input: SetHoursInput = payload;
      if (item) {
        input = Object.fromEntries(Object.entries(input).filter(([field, value]) => item[field as keyof Hours] !== value));
        if (!Object.keys(input).length) return;
      }
      await onSave(input);
    },
  });

  /**
   * Chooses the staff member and clears a session chosen from the previous staff member's list.
   * @example selectStaffId('staff-2') // draft.sessionId becomes ''
   */
  const selectStaffId = (staffId: string) => {
    form.setValue('staffId', staffId);
    form.setValue('sessionId', '');
  };

  /**
   * Chooses a session and moves the entry to that session's date; '' clears the choice.
   * @example selectSessionId('session-1') // draft.date becomes session-1's date
   */
  const selectSessionId = (sessionId: string) => {
    const session = sessions.find(option => option.id === sessionId);
    form.setValue('sessionId', sessionId);
    if (session) form.setValue('date', session.date);
  };

  const action: ModalAction = item ? 'update' : 'add';
  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    sessions,
    sessionsLoading: sessionsQuery.isLoading,
    sessionsError: sessionsQuery.error ? getErrorMessage(sessionsQuery.error, 'Could not load sessions') : undefined,
    save,
    action,
    statusMessages: {
      pending: item ? 'Updating logged hours...' : 'Logging hours...',
      error: item ? 'Unable to update logged hours' : 'Unable to log hours',
    },
    selectStaffId,
    selectSessionId,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
