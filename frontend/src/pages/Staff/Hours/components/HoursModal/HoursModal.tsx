import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { CreateHoursInput, Hours } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursFormData } from '../../types';
import { useProgramCategoryReferences, useProgramReferences, useStaffReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import useHoursModal from './hooks/useHoursModal';
import './HoursModal.css';

export interface HoursModalData extends HoursFormData {
  onSave: (input: CreateHoursInput, item?: Hours) => Promise<void>;
}

/** Mounts the Hours editor for add and edit actions. */
export default function HoursModal(data: HoursModalData) {
  return <Modal
    data={data}
    title={(data: HoursModalData) => data.item ? 'Edit Logged Hours' : 'Log Hours'}
    maxWidth="620px"
    content={HoursForm}
    onSave={(input, data) => data.onSave(input, data.item)}
  />;
}

/** Displays the draft and loads the staff, program, and Hours options used by its fields. */
function HoursForm(props: ModalContentProps<HoursModalData, CreateHoursInput>) {
  const form = useHoursModal(props.data);
  const staffData = useStaffReferences('hours');
  const programData = useProgramReferences({ includeInternal: true });
  const programId = form.draft.programId;
  const categoryData = useProgramCategoryReferences(programId, { enabled: Boolean(programId) });
  const staff = staffData.data?.filter(member => member.writable) ?? [];
  const programs = programData.data ?? [];
  const categories = categoryData.data ?? [];
  const categoryError = categoryData.error ? 'Could not load program categories.' : form.errors.category?.message;

  return (
    <form id={props.formId} ref={props.formRef} className="hours-form" onSubmit={form.handleSubmit(props.onSave)}>
      <FormField id="hours-staff" label="Staff member" error={form.errors.staffId?.message}>
        <FloatingSelect
          id="hours-staff"
          value={form.draft.staffId ?? ''}
          options={staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
          onChange={form.selectStaffId}
          placeholder="Select staff member"
          ariaLabel="Staff member"
          disabled={staff.length === 0}
        />
      </FormField>
      <div className="form-pair">
        <FormField id="hours-program" label="Program *" error={form.errors.programId?.message}>
          <FloatingSelect
            id="hours-program"
            value={form.draft.programId ?? ''}
            options={programs.map(({ id, title }) => ({ id, label: title }))}
            onChange={form.selectProgramId}
            placeholder="Select a program"
            ariaLabel="Program"
          />
        </FormField>
        <FormField id="hours-category" label="Category *" error={categoryError}>
          <FloatingSelect
            id="hours-category"
            value={form.draft.category ?? ''}
            options={categories.map(({ id, name }) => ({ id, label: name }))}
            onChange={form.selectCategory}
            placeholder={programId ? 'Select a category' : 'Select a program first'}
            disabled={!programId || categories.length === 0 || Boolean(categoryData.error)}
            loading={categoryData.isLoading}
            ariaLabel="Category"
          />
        </FormField>
      </div>
      <div className="form-pair">
        <FormField id="hours-date" label="Date" error={form.errors.date?.message}>
          <input
            id="hours-date"
            type="date"
            {...form.register('date')}
            required
          />
        </FormField>
        <FormField id="hours-duration" label="Hours" error={form.errors.hours?.message}>
          <input
            id="hours-duration"
            type="number"
            step="any"
            {...form.register('hours', { valueAsNumber: true })}
            required
          />
        </FormField>
      </div>
      <FormField id="hours-note" label="Note" error={form.errors.note?.message}>
        <textarea id="hours-note" {...form.register('note')} rows={5} maxLength={2000} required />
      </FormField>
    </form>
  );
}
