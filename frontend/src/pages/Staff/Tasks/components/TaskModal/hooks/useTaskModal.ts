import { useForm, type UseFormHandleSubmit, type UseFormSetValue, type UseFormRegister } from 'react-hook-form';

import type { SetTaskInput } from '../../../api/tasks.api';
import type { Task, TaskModalState } from '../../../types';
import { getFormSubmitStatus, type SubmitStatus, type SubmitStatusMessages } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { getDate } from '../../../../../../common/utils/date';

export interface UseTaskModalOptions {
  target: NonNullable<TaskModalState>;
  onSave: (input: SetTaskInput) => Promise<void>;
}

type TaskDraft = Pick<Task, 'title' | 'staffId' | 'startDate' | 'dueDate'> & {
  programId: string;
  category: Task['category'] | '';
  details: string;
};

interface TaskModalResult {
  draft: TaskDraft;
  register: UseFormRegister<TaskDraft>;
  setValue: UseFormSetValue<TaskDraft>;
  updateStartDate: (value: Task['startDate']) => void;
  isFormLocked: boolean;
  submitStatus: SubmitStatus;
  statusMessages: SubmitStatusMessages;
  submit: ReturnType<UseFormHandleSubmit<TaskDraft>>;
}

/**
 * Owns one mounted task draft and its submission feedback.
 * Missing add dates default to today for the start and the start date for the due date.
 * @example useTaskModal({ target, onSave }) // saved record updates preserve the draft
 */
export default function useTaskModal({
  target,
  onSave,
}: UseTaskModalOptions): TaskModalResult {
  const task = target.mode === 'edit' ? target.task : undefined;
  const addContext = target.mode === 'add' ? target.context : undefined;
  const startDate = task?.startDate ?? addContext?.startDate ?? getDate();
  const { register, watch, setValue, handleSubmit, setError, formState } = useForm<TaskDraft>({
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
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  const updateStartDate = (value: string) => {
    setValue('startDate', value);
    setValue('dueDate', value);
  };

  const submit = handleSubmit(async draft => {
    const title = draft.title.trim();
    if (!title) {
      setError('root.submission', { message: 'Enter a task title.' });
      return;
    }
    if (!draft.category) {
      setError('root.submission', { message: 'Select a category.' });
      return;
    }
    if (draft.startDate && draft.dueDate && draft.dueDate < draft.startDate) {
      setError('root.submission', { message: 'Due date must be on or after start date.' });
      return;
    }

    try {
      const input: SetTaskInput = {
        title,
        details: draft.details.trim() || null,
        category: draft.category,
        programId: draft.programId || null,
        startDate: draft.startDate,
        dueDate: draft.dueDate,
        staffId: draft.staffId,
      };

      await onSave(input);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, task ? 'Unable to update task' : 'Unable to create task') });
    }
  });

  const statusMessages = {
    submitting: task ? 'Updating task…' : 'Creating task…',
    success: task ? 'Task updated.' : 'Task created.',
    error,
  };

  return {
    draft,
    register,
    setValue,
    updateStartDate,
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    submitStatus,
    statusMessages,
    submit,
  };
}
