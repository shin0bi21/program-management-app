import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setTaskSchema } from '../../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import type { TaskFormData } from '../../../types';
import { getDate } from '../../../../../../common/utils/date';

/** Initializes and validates a task draft using the saved task or selected calendar context. */
export default function useTaskModal({ task, context }: TaskFormData) {
  const startDate = task?.startDate ?? context?.startDate ?? getDate();
  const form = useForm({
    resolver: zodResolver(setTaskSchema.body),
    defaultValues: {
      title: task?.title ?? '',
      staffId: task?.staffId ?? context?.staffId ?? '',
      programId: task?.programId ?? '',
      category: task?.category,
      startDate,
      dueDate: task?.dueDate ?? context?.dueDate ?? startDate,
      details: task?.details ?? '',
    },
  });
  const { field: staffIdField } = useController({ control: form.control, name: 'staffId' });
  const { field: programIdField } = useController({ control: form.control, name: 'programId' });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });

  /**
   * Chooses the start date and moves the due date to match it; a cleared start keeps the due date.
   * @example selectStartDate('2026-09-20') // draft.dueDate becomes '2026-09-20'
   */
  const selectStartDate = (startDate: string) => {
    form.setValue('startDate', startDate);
    if (startDate) form.setValue('dueDate', startDate);
  };

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    selectStaffId: staffIdField.onChange,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    selectStartDate,
    handleSubmit: form.handleSubmit,
  };
}
