import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { Hours, SetHoursInput } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { useProgramCategoryReferences, useProgramReferences, useStaffReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { setHours } from '../../api/hours.api';
import useHoursModal, { type UseHoursModalOptions } from './hooks/useHoursModal';
import './HoursModal.css';

export interface HoursModalProps extends UseHoursModalOptions {
  onSaved: (entry: Hours) => void;
}

/**
 * Logs or edits hours and saves them.
 * @param data - Entry to edit, or starting values for a new one, and a callback that receives the saved entry.
 * @example openModal(HoursModal, { entry, onSaved })
 */
export default function HoursModal(data: HoursModalProps) {
  return <Modal
    data={data}
    title={(data: HoursModalProps) => data.entry ? 'Edit Logged Hours' : 'Log Hours'}
    maxWidth="620px"
    content={HoursForm}
    onSave={async (input: SetHoursInput, data) => data.onSaved(await setHours(input, data.entry?.id))}
  />;
}

/** Displays the draft and loads the staff, program, and Hours options used by its fields. */
function HoursForm(props: ModalContentProps<HoursModalProps, SetHoursInput>) {
  const form = useHoursModal(props.data);
  const staffData = useStaffReferences('hours');
  const programData = useProgramReferences({ scope: 'assigned', includeInternal: true });
  const programId = form.draft.programId;
  const categoryData = useProgramCategoryReferences(programId, { enabled: Boolean(programId) });
  const staff = staffData.data?.filter(member => member.writable) ?? [];
  const programs = programData.data ?? [];
  const categories = categoryData.data ?? [];
  const categoryError = categoryData.error ? 'Could not load program categories.' : form.errors.category?.message;
  const saved = props.data.entry;

  return (
    <form id={props.formId} ref={props.formRef} className="hours-form" onSubmit={form.handleSubmit(props.onSave)}>
      <FormField id="hours-staff" label="Staff member" error={form.errors.staffId?.message}>
        <FloatingSelect
          id="hours-staff"
          value={form.draft.staffId ?? ''}
          options={staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
          savedOption={saved && { id: saved.staffId, label: `${saved.firstName} ${saved.lastName}` }}
          onChange={form.selectStaffId}
          placeholder="Select staff member"
          ariaLabel="Staff member"
          loading={staffData.isLoading}
        />
      </FormField>
      <div className="form-pair">
        <FormField id="hours-program" label="Program *" error={form.errors.programId?.message}>
          <FloatingSelect
            id="hours-program"
            value={form.draft.programId ?? ''}
            options={programs.map(({ id, title }) => ({ id, label: title }))}
            savedOption={saved && { id: saved.programId, label: saved.program }}
            onChange={form.selectProgramId}
            placeholder="Select a program"
            loading={programData.isLoading}
            ariaLabel="Program"
          />
        </FormField>
        <FormField id="hours-category" label="Category *" error={categoryError}>
          <FloatingSelect
            id="hours-category"
            value={form.draft.category ?? ''}
            options={categories.map(({ id, name }) => ({ id, label: name }))}
            savedOption={saved?.programId === programId ? { id: saved.category, label: saved.categoryLabel } : undefined}
            onChange={form.selectCategory}
            placeholder={programId ? 'Select a category' : 'Select a program first'}
            disabled={!programId || Boolean(categoryData.error)}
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
