import { useController, useForm } from 'react-hook-form';

import type { SetTaskInput } from '../../../api/tasks.api';
import type { Task, TaskModalTarget } from '../../../types';
import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';

export interface UseTaskModalOptions {
  target: TaskModalTarget;
  onSave: (input: SetTaskInput) => Promise<void>;
}

type TaskDraft = Pick<Task, 'title' | 'staffId' | 'startDate' | 'dueDate'> & {
  programId: string;
  category: Task['category'] | '';
  details: string;
};

/**
 * Owns one mounted task draft and its submission feedback.
 * Missing add dates default to today for the start and the start date for the due date.
 * @example useTaskModal({ target, onSave }) // saved record updates preserve the draft
 */
export default function useTaskModal({
  target,
  onSave,
}: UseTaskModalOptions) {
  const task = target.mode === 'edit' ? target.task : undefined;
  const addContext = target.mode === 'add' ? target.context : undefined;
  const startDate = task?.startDate ?? addContext?.startDate ?? getDate();
  const { control, register, watch, setValue, handleSubmit, setError, formState } = useForm<TaskDraft>({
    defaultValues: {
      title: task?.title ?? '',
      staffId: task?.staffId ?? addContext?.staffId ?? '',
      programId: task?.programId ?? '',
      category: task?.category ?? '',
      startDate,
      dueDate: task?.dueDate ?? addContext?.dueDate ?? startDate,
      details: task?.details ?? '',
    },
  });
  const { field: staffIdField } = useController({ control, name: 'staffId' });
  const { field: programIdField } = useController({ control, name: 'programId' });
  const { field: categoryField } = useController({ control, name: 'category' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  /**
   * Chooses the start date and moves the due date to match it; a cleared start keeps the due date.
   * @example selectStartDate('2026-09-20') // draft.dueDate becomes '2026-09-20'
   */
  const selectStartDate = (startDate: string) => {
    setValue('startDate', startDate);
    if (startDate) setValue('dueDate', startDate);
  };

  /**
   * Saves trimmed task fields once the title, category, program, and date order are valid.
   * @example await submit() // onSave({ title: 'Prepare workshop', details: null, ... })
   */
  const submit = handleSubmit(async draft => {
    const title = draft.title.trim();
    if (!title) {
      setError('root.submission', { message: 'Enter a task title.' });
      return;
    }
    if (!draft.staffId) {
      setError('root.submission', { message: 'Select a staff member.' });
      return;
    }
    if (!draft.category) {
      setError('root.submission', { message: 'Select a category.' });
      return;
    }
    if (!draft.programId) {
      setError('root.submission', { message: 'Select a program.' });
      return;
    }
    if (!draft.startDate || !draft.dueDate) {
      setError('root.submission', { message: 'Enter a start date and due date.' });
      return;
    }
    if (draft.dueDate < draft.startDate) {
      setError('root.submission', { message: 'Due date must be on or after start date.' });
      return;
    }

    try {
      const input: SetTaskInput = {
        title,
        details: draft.details.trim() || null,
        category: draft.category,
        programId: draft.programId,
        startDate: draft.startDate,
        dueDate: draft.dueDate,
        staffId: draft.staffId,
      };

      await onSave(input);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, task ? 'Unable to update task' : 'Unable to create task') });
    }
  });

  const action: ModalAction = task ? 'update' : 'add';
  return {
    draft,
    register,
    submitStatus,
    action,
    statusMessages: {
      submitting: task ? 'Updating task…' : 'Creating task…',
      error,
    },
    selectStaffId: staffIdField.onChange,
    selectProgramId: programIdField.onChange,
    selectCategory: categoryField.onChange,
    selectStartDate,
    submit,
  };
}
