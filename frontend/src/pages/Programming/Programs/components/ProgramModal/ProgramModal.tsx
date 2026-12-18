import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import { programWeekdaySchema } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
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
export default function ProgramModal(props: ProgramModalProps) {
  const form = useProgramModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={props.target.mode === 'edit' ? 'Edit Program' : 'Add Program'}
      formId="program-form"
      save={form.save}
      statusMessages={form.statusMessages}
      action={form.action}
    >
      <form
        id="program-form"
        onSubmit={form.submit}
      >
        <FormField id="program-title" label="Program Title" error={form.errors.title?.message}>
          <input
            id="program-title"
            required
            maxLength={120}
            {...form.register('title')}
          />
        </FormField>
        <FormField id="program-description" label="Description" error={form.errors.description?.message}>
          <textarea
            id="program-description"
            rows={4}
            maxLength={2000}
            {...form.register('description')}
          />
        </FormField>
        <div className="form-row">
          <FormField id="program-min-age" label="Minimum Age" error={form.errors.minAge?.message}>
            <input
              id="program-min-age"
              type="number"
              min={0}
              max={30}
              {...form.register('minAge', { setValueAs: value => value == null || value === '' ? null : Number(value) })}
            />
          </FormField>
          <FormField id="program-max-age" label="Maximum Age" error={form.errors.maxAge?.message}>
            <input
              id="program-max-age"
              type="number"
              min={0}
              max={30}
              {...form.register('maxAge', { setValueAs: value => value == null || value === '' ? null : Number(value) })}
            />
          </FormField>
        </div>
        <FormField id="program-default-weekday" label="Default Session Day" error={form.errors.defaultDayOfWeek?.message}>
          <FloatingSelect
            id="program-default-weekday"
            value={form.draft.defaultDayOfWeek ?? ''}
            placeholder="Select a day"
            action={form.draft.defaultDayOfWeek
              ? { label: 'Clear schedule defaults', onSelect: () => form.selectDefaultDayOfWeek('') }
              : undefined}
            onChange={form.selectDefaultDayOfWeek}
            options={programWeekdaySchema.options.map(day => ({
              id: day,
              label: day[0].toUpperCase() + day.slice(1),
            }))}
          />
        </FormField>
        <div className="form-row">
          <FormField id="program-default-start" label="Default Start Time" error={form.errors.defaultStartTime?.message}>
            <input
              id="program-default-start"
              type="time"
              {...form.register('defaultStartTime', { setValueAs: value => value || null })}
            />
          </FormField>
          <FormField id="program-default-end" label="Default End Time" error={form.errors.defaultEndTime?.message}>
            <input
              id="program-default-end"
              type="time"
              {...form.register('defaultEndTime', { setValueAs: value => value || null })}
            />
          </FormField>
        </div>
        <FormField id="program-enrollment-required" label="Enrollment Required">
          <FloatingSelect
            id="program-enrollment-required"
            value={form.draft.enrollmentRequired ? 'yes' : 'no'}
            onChange={value => form.selectEnrollmentRequired(value === 'yes')}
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
