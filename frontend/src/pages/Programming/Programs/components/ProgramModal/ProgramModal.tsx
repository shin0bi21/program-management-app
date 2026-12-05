import type { ReactElement } from 'react';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import { PROGRAM_WEEKDAYS, type Program, type ProgramWeekday } from '../../types';
import useProgramModal, { type UseProgramModalOptions } from './hooks/useProgramModal';

interface ProgramModalProps extends UseProgramModalOptions {
  onClose: () => void;
}

/**
 * Edits one program for the lifetime of its open dialog.
 * Callers mount this modal only while open (e.g. `{target && <ProgramModal key={targetKey} ... />}`).
 * @param props - Active add/edit target and save/close callbacks.
 * @example <ProgramModal target={{ mode: 'add' }} onClose={close} onSave={save} />
 */
export default function ProgramModal({ target, onClose, onSave }: ProgramModalProps): ReactElement {
  const workflow = useProgramModal({ target, onSave });
  const isEdit = target.mode === 'edit';

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Program' : 'Add Program'}
      formId="program-form"
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
    >
      <form
        id="program-form"
        aria-busy={workflow.isFormLocked}
        onSubmit={workflow.submit}
      >
        <FormField id="program-title" label="Program Title">
          <input
            id="program-title"
            required
            maxLength={120}
            disabled={workflow.isFormLocked}
            {...workflow.register('title')}
          />
        </FormField>
        <FormField id="program-description" label="Description">
          <textarea
            id="program-description"
            rows={4}
            maxLength={2000}
            disabled={workflow.isFormLocked}
            {...workflow.register('description')}
          />
        </FormField>
        <div className="form-row">
          <FormField id="program-min-age" label="Minimum Age">
            <input
              id="program-min-age"
              type="number"
              min={0}
              max={30}
              disabled={workflow.isFormLocked}
              {...workflow.register('minAge')}
            />
          </FormField>
          <FormField id="program-max-age" label="Maximum Age">
            <input
              id="program-max-age"
              type="number"
              min={0}
              max={30}
              disabled={workflow.isFormLocked}
              {...workflow.register('maxAge')}
            />
          </FormField>
        </div>
        <FormField id="program-default-weekday" label="Default Session Day">
          <FloatingSelect
            id="program-default-weekday"
            value={workflow.draft.defaultDayOfWeek}
            disabled={workflow.isFormLocked}
            placeholder="Select a day"
            action={workflow.draft.defaultDayOfWeek ? {
              label: 'Clear schedule defaults',
              onSelect: () => {
                workflow.setValue('defaultDayOfWeek', '');
                workflow.setValue('defaultStartTime', '');
                workflow.setValue('defaultEndTime', '');
              },
            } : undefined}
            onChange={value => workflow.setValue('defaultDayOfWeek', value as ProgramWeekday)}
            options={PROGRAM_WEEKDAYS.map(day => ({
              id: day,
              label: day[0].toUpperCase() + day.slice(1),
            }))}
          />
        </FormField>
        <div className="form-row">
          <FormField id="program-default-start" label="Default Start Time">
            <input
              id="program-default-start"
              type="time"
              disabled={workflow.isFormLocked}
              {...workflow.register('defaultStartTime')}
            />
          </FormField>
          <FormField id="program-default-end" label="Default End Time">
            <input
              id="program-default-end"
              type="time"
              disabled={workflow.isFormLocked}
              {...workflow.register('defaultEndTime')}
            />
          </FormField>
        </div>
        <FormField id="program-timezone" label="Session Timezone">
          <FloatingSelect
            id="program-timezone"
            value={workflow.draft.timezone}
            disabled={workflow.isFormLocked}
            options={[{ id: 'America/Toronto', label: 'Toronto (Eastern Time)' }]}
            onChange={value => workflow.setValue('timezone', value as Program['timezone'])}
          />
        </FormField>
        <FormField id="program-enrollment-required" label="Enrollment Required">
          <FloatingSelect
            id="program-enrollment-required"
            value={workflow.draft.enrollmentRequired ? 'yes' : 'no'}
            disabled={workflow.isFormLocked}
            onChange={value => workflow.setValue('enrollmentRequired', value === 'yes')}
            options={[
              { id: 'yes', label: 'Yes' },
              { id: 'no', label: 'No' },
            ]}
          />
        </FormField>
      </form>
    </Modal>
  );
}
