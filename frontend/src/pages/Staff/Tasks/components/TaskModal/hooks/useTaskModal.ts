import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import { setTaskSchema, type SetTaskInput } from '../../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import type { TaskModalTarget } from '../../../types';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getDate } from '../../../../../../common/utils/date';

export interface UseTaskModalOptions {
  target: TaskModalTarget;
  onSave: (input: SetTaskInput) => Promise<void>;
}

/**
 * Owns one mounted task draft and hands the validated task to the owner's save.
 * Missing add dates default to today for the start and the start date for the due date.
 * @example useTaskModal({ target, onSave }) // submit() calls onSave({ title: 'Prepare workshop', details: null, ... })
 */
export default function useTaskModal({
  target,
  onSave,
}: UseTaskModalOptions) {
  const task = target.mode === 'edit' ? target.task : undefined;
  const addContext = target.mode === 'add' ? target.context : undefined;
  const startDate = task?.startDate ?? addContext?.startDate ?? getDate();
  const form = useForm({
    resolver: zodResolver(setTaskSchema.body),
    defaultValues: {
      title: task?.title ?? '',
      staffId: task?.staffId ?? addContext?.staffId ?? '',
      programId: task?.programId ?? '',
      category: task?.category,
      startDate,
      dueDate: task?.dueDate ?? addContext?.dueDate ?? startDate,
      details: task?.details ?? '',
    },
  });
  const save = useMutation({ mutationFn: (input: SetTaskInput) => onSave(input) });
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

  const action: ModalAction = task ? 'update' : 'add';
  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: task ? 'Updating task…' : 'Creating task…',
      error: task ? 'Unable to update task' : 'Unable to create task',
    },
    selectStaffId: staffIdField.onChange,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    selectStartDate,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
