import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { SetTaskInput, Task } from '../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import useTaskReferenceData from '../../hooks/data/useTaskReferenceData';
import type { TaskFormData } from '../../types';
import useTaskModal from './hooks/useTaskModal';
import './TaskModal.css';

export interface TaskModalData extends TaskFormData {
  onSave: (input: SetTaskInput, task?: Task) => Promise<void>;
}

/** Mounts the shared task editor for calendar and table actions. */
export default function TaskModal(data: TaskModalData) {
  return <Modal
    data={data}
    title={(data: TaskModalData) => data.task ? 'Edit Task' : 'Add Task'}
    maxWidth="620px"
    content={TaskForm}
    onSave={(input, data) => data.onSave(input, data.task)}
  />;
}

/** Displays and validates the fields for the current task opening. */
function TaskForm(props: ModalContentProps<TaskModalData, SetTaskInput>) {
  const form = useTaskModal(props.data);
  const { staffData, programData, taskData } = useTaskReferenceData();
  const staff = staffData.data?.filter(member => member.writable) ?? [];
  const programs = programData.data ?? [];
  const categories = taskData.data?.categories ?? [];
  const staffId = props.data.context?.staffId;

  return (
    <form id={props.formId} ref={props.formRef} className="task-modal__form" onSubmit={form.handleSubmit(props.onSave)}>
      <FormField id="task-title" label="Task title *" error={form.errors.title?.message}>
        <input
          id="task-title"
          {...form.register('title')}
          maxLength={255}
          required
        />
      </FormField>

      {!staffId && <FormField id="task-staff" label="Staff *" error={form.errors.staffId?.message}>
        <FloatingSelect
          id="task-staff"
          value={form.draft.staffId}
          options={staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
          onChange={form.selectStaffId}
          placeholder="Select staff"
          ariaLabel="Task staff"
        />
      </FormField>}

      <div className="task-modal__field-row">
        <FormField id="task-program" label="Program *" error={form.errors.programId?.message}>
          <FloatingSelect
            id="task-program"
            value={form.draft.programId}
            options={programs.map(({ id, title }) => ({ id, label: title }))}
            onChange={form.selectProgramId}
            placeholder="Select a program"
            ariaLabel="Task program"
          />
        </FormField>

        <FormField id="task-category" label="Category *" error={form.errors.category?.message}>
          <FloatingSelect
            id="task-category"
            value={form.draft.category ?? ''}
            options={categories.map(({ id, name }) => ({ id, label: name }))}
            onChange={form.selectCategory}
            ariaLabel="Task category"
          />
        </FormField>
      </div>

      <div className="task-modal__field-row">
        <FormField id="task-start-date" label="Start date *" error={form.errors.startDate?.message}>
          <input
            id="task-start-date"
            type="date"
            required
            {...form.register('startDate', { onChange: event => form.selectStartDate(event.target.value) })}
          />
        </FormField>
        <FormField id="task-due-date" label="Due date *" error={form.errors.dueDate?.message}>
          <input
            id="task-due-date"
            type="date"
            required
            min={form.draft.startDate || undefined}
            {...form.register('dueDate')}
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
