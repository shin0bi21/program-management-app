import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';

import type { ProgramReference, StaffReference } from '../../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';

import useTaskModal, { type UseTaskModalOptions } from './hooks/useTaskModal';

import type { TaskReferenceData } from '../../../../../../../backend/src/features/staff/tasks/contracts/task.schemas';
import './TaskModal.css';

interface TaskModalProps extends UseTaskModalOptions {
  staff: readonly StaffReference[];
  programs: readonly ProgramReference[];
  categories: Readonly<TaskReferenceData['categories']>;
  onClose: () => void;
}

/**
 * Displays one mounted task editor using its supplied row or add context.
 * @param props - Edit/add target, page reference choices, and save/close callbacks.
 * @example <TaskModal target={{ mode: 'edit', task }} {...options} />
 */
export default function TaskModal(props: TaskModalProps) {
  const form = useTaskModal(props);
  const isEdit = props.target.mode === 'edit';
  const staffId = props.target.mode === 'add' ? props.target.context.staffId : undefined;

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={isEdit ? 'Edit Task' : 'Add Task'}
      maxWidth="620px"
      formId="task-form"
      save={form.save}
      statusMessages={form.statusMessages}
      action={form.action}
    >
      <form id="task-form" className="task-modal__form" onSubmit={form.submit}>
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
            options={props.staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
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
              options={props.programs.map(({ id, title }) => ({ id, label: title }))}
              onChange={form.selectProgramId}
              placeholder="Select a program"
              ariaLabel="Task program"
            />
          </FormField>

          <FormField id="task-category" label="Category *" error={form.errors.category?.message}>
            <FloatingSelect
              id="task-category"
              value={form.draft.category ?? ''}
              options={props.categories.map(({ id, name }) => ({ id, label: name }))}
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
    </Modal>
  );
}
