import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';

import { hoursFormSchema } from '../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import { getUser } from '../../../../../../auth/storage';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';
import { getHoursSessions } from '../api/hoursModal.api';
import type { HoursFormData } from '../../../types';

/** Initializes an editable Hours draft from the saved entry or calendar defaults. */
export default function useHoursModal({ item, context }: HoursFormData) {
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

  /**
   * Chooses the staff member and clears a session chosen from the previous staff member's list.
   * @example selectStaffId('staff-2') // draft.sessionId becomes ''
   */
  const selectStaffId = (nextStaffId: string) => {
    if (nextStaffId === form.getValues('staffId')) return;

    form.setValue('staffId', nextStaffId);
    form.setValue('sessionId', '');
  };

  /**
   * Chooses a session for the current staff member and date, or clears the choice.
   * @example selectSessionId('session-1') // keeps the selected work date
   */
  const selectSessionId = (sessionId: string) => {
    form.setValue('sessionId', sessionId);
  };

  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    sessions: sessionsQuery.data ?? [],
    sessionsLoading: sessionsQuery.isLoading,
    sessionsError: sessionsQuery.error ? getErrorMessage(sessionsQuery.error, 'Could not load sessions') : undefined,
    selectStaffId,
    selectSessionId,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
