import type { ReactElement } from 'react';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import type { ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import type { HoursReferenceData } from '../../api/hours.api';
import type { HoursCategory } from '../../types';
import useHoursModal, { type UseHoursModalOptions } from './hooks/useHoursModal';
import './HoursModal.css';

type HoursModalProps = UseHoursModalOptions & {
  onClose: () => void;
  staff: readonly StaffReference[];
  programs: readonly ProgramReference[];
  categories: Readonly<HoursReferenceData['categories']>;
};

/**
 * Owns one mounted Hours add/edit draft until close or save completion.
 * Saved entries and contextual staff/task targets lock staff; other additions default to the signed-in staff member.
 * Callers mount this modal only while open (e.g. `{target && <HoursModal key={targetKey} target={target} ... />}`).
 * @param props - Supplied entry/context, page references, and save/close callbacks.
 * @example <HoursModal target={{ mode: 'edit', item }} {...options} />
 */
export default function HoursModal({
  staff,
  programs,
  target,
  onSave,
  onClose,
  canCompleteTask = false,
  categories,
}: HoursModalProps): ReactElement {
  const workflow = useHoursModal({ target, onSave, canCompleteTask });
  const { draft } = workflow;
  const isFormLocked = workflow.submitStatus === 'submitting' || workflow.submitStatus === 'success';
  const isTaskEntry = draft.type === 'task';
  const isSessionEntry = draft.type === 'session';
  const isRegularEntry = draft.type === 'regular';
  const isEdit = target.mode === 'edit';
  const addContext = target.mode === 'add' ? target.context : undefined;
  const staffLocked = target.mode !== 'add' || Boolean(addContext?.staffId);
  const sessionDateLocked = isSessionEntry && (isEdit || Boolean(addContext?.date));
  const sourceMissing = (isTaskEntry && !draft.taskId) || (isSessionEntry && !draft.sessionId);
  const submitDisabled = !staff.length || !draft.staffId || sourceMissing;
  let sessionPlaceholder = workflow.sessionOptions.length ? 'Select session' : 'No sessions on this date';
  if (workflow.sessionsLoading) sessionPlaceholder = 'Loading sessions…';

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Logged Hours' : 'Log Hours'}
      maxWidth="620px"
      formId="hours-form"
      submitDisabled={submitDisabled}
      status={workflow.submitStatus}
      statusMessages={{
        submitting: isEdit ? 'Updating logged hours...' : 'Logging hours...',
        success: isEdit ? 'Logged hours updated.' : 'Hours logged successfully.',
        error: workflow.error,
      }}
    >
      <form id="hours-form" className="hours-form" onSubmit={workflow.submit}>
        <div className="hours-form__staff">
          <FormField id="hours-staff" label="Staff member">
            <FloatingSelect
              id="hours-staff"
              value={draft.staffId}
              options={staff.map(({ id, name }) => ({ id, label: name }))}
              onChange={workflow.selectStaff}
              placeholder="Select staff member"
              ariaLabel="Staff member"
              disabled={isFormLocked
                || staff.length === 0
                || staffLocked}
            />
          </FormField>
        </div>

        {isTaskEntry && (
          <div className="hours-form__source">
            <FormField
              id="hours-assigned-task"
              label="Task *"
              error={workflow.tasksError}
            >
              <FloatingSelect
                id="hours-assigned-task"
                value={draft.taskId}
                options={workflow.taskOptions.map(task => ({ id: task.id, label: task.title }))}
                onChange={value => workflow.setValue('taskId', value)}
                placeholder={workflow.tasksLoading ? 'Loading assigned tasks…' : 'Select assigned task'}
                ariaLabel="Task"
                disabled={isFormLocked || workflow.tasksLoading || workflow.taskLocked}
              />
            </FormField>
          </div>
        )}

        {isTaskEntry && !isEdit && canCompleteTask && (
          <label className="hours-form__complete-task">
            <input
              type="checkbox"
              {...workflow.register('completeTask')}
              disabled={isFormLocked}
            />
            Task completed
          </label>
        )}

        {isSessionEntry && (
          <div className="hours-form__source">
            <FormField id="hours-session" label="Session *" error={workflow.sessionsError}>
              <FloatingSelect
                id="hours-session"
                value={draft.sessionId}
                options={workflow.sessionOptions.map(({ id, title }) => ({ id, label: title }))}
                onChange={workflow.selectSession}
                placeholder={sessionPlaceholder}
                ariaLabel="Session"
                disabled={isFormLocked || workflow.sessionsLoading}
              />
            </FormField>
          </div>
        )}

        {isRegularEntry && <>
          <FormField id="hours-program" label="Program (optional)">
            <FloatingSelect
              id="hours-program"
              value={draft.programId}
              options={programs.map(({ id, title }) => ({ id, label: title }))}
              onChange={value => workflow.setValue('programId', value)}
              placeholder="Select a program"
              ariaLabel="Program"
              disabled={isFormLocked}
              action={draft.programId
                ? { label: 'Clear program', onSelect: () => workflow.setValue('programId', '') }
                : undefined}
            />
          </FormField>

          <FormField id="hours-category" label="Category *">
            <FloatingSelect
              id="hours-category"
              value={draft.category}
              options={categories.filter(option => option.id !== 'program_delivery').map(({ id, name }) => ({ id, label: name }))}
              onChange={value => workflow.setValue(
                'category',
                value as Exclude<HoursCategory, 'program_delivery'>,
              )}
              ariaLabel="Category"
              disabled={isFormLocked}
            />
          </FormField>
        </>}

        <FormField id="hours-date" label="Date">
          <input
            id="hours-date"
            type="date"
            {...workflow.register('date', { onChange: event => workflow.updateDate(event.target.value) })}
            required
            disabled={isFormLocked || sessionDateLocked}
          />
        </FormField>

        <FormField id="hours-duration" label="Hours">
          <input
            id="hours-duration"
            type="number"
            min="0.25"
            max="24"
            step="0.25"
            {...workflow.register('hours')}
            required
            disabled={isFormLocked}
          />
        </FormField>

        <div className="hours-form__note">
          <FormField id="hours-note" label="Note">
            <textarea
              id="hours-note"
              {...workflow.register('note')}
              rows={5}
              maxLength={2000}
              required
              disabled={isFormLocked}
            />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
