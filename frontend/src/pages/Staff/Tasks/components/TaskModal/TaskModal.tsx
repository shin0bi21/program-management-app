import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { SetTaskInput, Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { useProgramCategoryReferences, useProgramReferences, useStaffReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { setTask } from '../../api/tasks.api';
import useTaskModal, { type UseTaskModalOptions } from './hooks/useTaskModal';

export interface TaskModalProps extends UseTaskModalOptions {
  onSaved: (task: Task) => void;
}

/**
 * Adds or edits a task and saves it.
 * @param data - Task to edit, or starting values for a new one, and a callback that receives the saved task.
 * @example openModal(TaskModal, { task, onSaved })
 */
export default function TaskModal(data: TaskModalProps) {
  return <Modal
    data={data}
    title={(data: TaskModalProps) => data.task ? 'Edit Task' : 'Add Task'}
    maxWidth="620px"
    content={TaskForm}
    onSave={async (input: SetTaskInput, data) => data.onSaved(await setTask(input, data.task?.id))}
  />;
}

/** Displays and validates the fields for the current task opening. */
function TaskForm(props: ModalContentProps<TaskModalProps, SetTaskInput>) {
  const form = useTaskModal(props.data);
  const staffData = useStaffReferences('tasks');
  const programData = useProgramReferences({ scope: 'assigned', includeInternal: true });
  const programId = form.draft.programId;
  const categoryData = useProgramCategoryReferences(programId, { enabled: Boolean(programId) });
  const staff = staffData.data?.filter(member => member.writable) ?? [];
  const programs = programData.data ?? [];
  const categories = categoryData.data ?? [];
  const categoryError = categoryData.error ? 'Could not load program categories.' : form.errors.category?.message;
  const saved = props.data.task;

  return (
    <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
      <FormField id="task-title" label="Title *" error={form.errors.title?.message}>
        <input
          id="task-title"
          {...form.register('title')}
          maxLength={255}
          required
        />
      </FormField>

      <FormField id="task-staff" label="Staff *" error={form.errors.staffId?.message}>
        <FloatingSelect
          id="task-staff"
          value={form.draft.staffId}
          options={staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
          savedOption={saved && { id: saved.staffId, label: `${saved.firstName} ${saved.lastName}` }}
          onChange={form.selectStaffId}
          placeholder="Select staff"
          ariaLabel="Task staff"
          loading={staffData.isLoading}
        />
      </FormField>

      <div className="form-pair">
        <FormField id="task-program" label="Program *" error={form.errors.programId?.message}>
          <FloatingSelect
            id="task-program"
            value={form.draft.programId}
            options={programs.map(({ id, title }) => ({ id, label: title }))}
            savedOption={saved && { id: saved.programId, label: saved.program }}
            onChange={form.selectProgramId}
            placeholder="Select a program"
            loading={programData.isLoading}
            ariaLabel="Task program"
          />
        </FormField>

        <FormField id="task-category" label="Category *" error={categoryError}>
          <FloatingSelect
            id="task-category"
            value={form.draft.category ?? ''}
            options={categories.map(({ id, name }) => ({ id, label: name }))}
            savedOption={saved?.programId === programId ? { id: saved.category, label: saved.categoryLabel } : undefined}
            onChange={form.selectCategory}
            placeholder={programId ? 'Select a category' : 'Select a program first'}
            disabled={!programId || Boolean(categoryData.error)}
            loading={categoryData.isLoading}
            ariaLabel="Task category"
          />
        </FormField>
      </div>

      <div className="form-pair">
        <FormField id="task-start-date" label="Start date *" error={form.errors.startDate?.message}>
          <input
            id="task-start-date"
            type="date"
            required
            {...form.registerDate('startDate')}
          />
        </FormField>
        <FormField id="task-due-date" label="Due date *" error={form.errors.dueDate?.message}>
          <input
            id="task-due-date"
            type="date"
            required
            {...form.registerDate('dueDate')}
          />
        </FormField>
      </div>
      <FormField id="task-details" label="Details (optional)" error={form.errors.details?.message}>
        <textarea
          id="task-details"
          {...form.register('details')}
          rows={4}
          maxLength={2000}
        />
      </FormField>
    </form>
  );
}
