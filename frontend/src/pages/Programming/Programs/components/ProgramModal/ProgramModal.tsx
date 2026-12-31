import Button from '../../../../../common/components/Button/Button';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { useProgramCategoryReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../../../../http/errors';
import { programWeekdaySchema, type Program, type SetProgramInput } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { setProgram } from '../../api/programs.api';
import useProgramModal, { type UseProgramModalOptions } from './hooks/useProgramModal';

export interface ProgramModalProps extends UseProgramModalOptions {
  onSaved: (program: Program) => void;
}

/**
 * Adds or edits a program and saves it.
 * @param data - Program to edit, if any, and a callback that receives the saved program.
 * @example openModal(ProgramModal, { program, onSaved })
 */
export default function ProgramModal(data: ProgramModalProps) {
  return <Modal
    data={data}
    title={({ program }: ProgramModalProps) => program ? 'Edit Program' : 'Add Program'}
    content={ProgramForm}
    onSave={async (input: SetProgramInput, { program, onSaved }) => onSaved(await setProgram(input, program?.id))}
  />;
}

/** Renders the fields and submits the validated draft. */
function ProgramForm(props: ModalContentProps<ProgramModalProps, SetProgramInput>) {
  const form = useProgramModal(props.data);
  const categories = useProgramCategoryReferences();
  const { data: categoryOptions = [], isLoading, error, refetch } = categories;

  return (
    <form id={props.formId} ref={isLoading || error ? undefined : props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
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
      <div className="form-pair">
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
          savedOption={undefined}
        />
      </FormField>
      <div className="form-pair">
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
          savedOption={undefined}
        />
      </FormField>
      <fieldset className="form-field-group">
        <legend>Categories</legend>
        <Checklist
          variant="form"
          ariaLabel="Categories"
          options={categoryOptions.map(({ id, name }) => ({ id, label: name }))}
          savedOptions={undefined}
          selectedIds={form.draft.categoryIds}
          onChange={form.selectCategoryIds}
          loading={isLoading}
          error={error && <>{getErrorMessage(error, 'Could not load categories')} <Button onClick={() => refetch()}>Retry categories</Button></>}
          emptyMessage="No categories are available."
        />
        {form.errors.categoryIds?.message && (
          <p className="field-error" role="alert">{form.errors.categoryIds.message}</p>
        )}
      </fieldset>
    </form>
  );
}
