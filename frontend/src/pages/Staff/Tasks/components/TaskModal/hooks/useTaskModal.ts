import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setTaskSchema, type Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { getDate } from '../../../../../../common/utils/date';

export interface UseTaskModalOptions {
  task?: Task;
  context?: Partial<Pick<Task, 'startDate' | 'dueDate' | 'staffId'>>;
}

/** Initializes and validates a task draft using the saved task or selected calendar context. */
export default function useTaskModal({ task, context }: UseTaskModalOptions) {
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
   * Registers a date field and moves the other date only when the range would be reversed.
   * @example registerDate('dueDate') // an earlier due date pulls the start date back
   */
  function registerDate(field: 'startDate' | 'dueDate') {
    return form.register(field, {
      onChange: () => {
        const { startDate, dueDate } = form.getValues();
        if (!startDate || !dueDate || startDate <= dueDate) return;

        if (field === 'startDate') form.setValue('dueDate', startDate);
        else form.setValue('startDate', dueDate);
      },
    });
  }

  return {
    draft: form.watch(),
    register: form.register,
    registerDate,
    errors: form.formState.errors,
    selectStaffId: staffIdField.onChange,
    selectProgramId: (programId: string) => {
      if (programId === programIdField.value) return;
      programIdField.onChange(programId);
      categoryField.onChange(undefined);
    },
    selectCategory: categoryField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
