import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { SetHoursInput, Hours } from '../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import type { HoursFormData } from '../../types';
import useHoursReferenceData from '../../hooks/data/useHoursReferenceData';
import useHoursModal from './hooks/useHoursModal';
import './HoursModal.css';

export interface HoursModalData extends HoursFormData {
  onSave: (input: SetHoursInput, item?: Hours) => Promise<void>;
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
function HoursForm(props: ModalContentProps<HoursModalData, SetHoursInput>) {
  const form = useHoursModal(props.data);
  const { staffData, programData, hoursData } = useHoursReferenceData();
  const staff = staffData.data?.filter(member => member.writable) ?? [];
  const programs = programData.data ?? [];
  const categories = hoursData.data?.categories ?? [];
  const isSessionEntry = form.draft.type === 'session';
  const isRegularEntry = form.draft.type === 'regular';
  const staffLocked = Boolean(props.data.item || props.data.context?.staffId);
  const sessionDateLocked = isSessionEntry && Boolean(props.data.item || props.data.context?.date);

  return (
    <form id={props.formId} ref={props.formRef} className="hours-form" onSubmit={form.handleSubmit(props.onSave)}>
      <div className="hours-form__staff">
        <FormField id="hours-staff" label="Staff member" error={form.errors.staffId?.message}>
          <FloatingSelect
            id="hours-staff"
            value={form.draft.staffId ?? ''}
            options={staff.map(({ id, firstName, lastName }) => ({ id, label: `${firstName} ${lastName}` }))}
            onChange={form.selectStaffId}
            placeholder="Select staff member"
            ariaLabel="Staff member"
            disabled={staff.length === 0 || staffLocked}
          />
        </FormField>
      </div>
      {isSessionEntry && (
        <div className="hours-form__source">
          <FormField id="hours-session" label="Session *" error={form.errors.sessionId?.message ?? form.sessionsError}>
            <FloatingSelect
              id="hours-session"
              value={form.draft.sessionId ?? ''}
              options={form.sessions.map(({ id, title }) => ({ id, label: title }))}
              onChange={form.selectSessionId}
              placeholder={form.sessions.length ? 'Select session' : 'No sessions on this date'}
              ariaLabel="Session"
              loading={form.sessionsLoading}
            />
          </FormField>
        </div>
      )}
      {isRegularEntry && <>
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
        <FormField id="hours-category" label="Category *" error={form.errors.category?.message}>
          <FloatingSelect
            id="hours-category"
            value={form.draft.category ?? ''}
            options={categories.map(({ id, name }) => ({ id, label: name }))}
            onChange={form.selectCategory}
            ariaLabel="Category"
          />
        </FormField>
      </>}
      <FormField id="hours-date" label="Date" error={form.errors.date?.message}>
        <input
          id="hours-date"
          type="date"
          {...form.register('date', { onChange: () => form.selectSessionId('') })}
          required
          disabled={sessionDateLocked}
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
      <div className="hours-form__note">
        <FormField id="hours-note" label="Note" error={form.errors.note?.message}>
          <textarea
            id="hours-note"
            {...form.register('note')}
            rows={5}
            maxLength={2000}
            required
          />
        </FormField>
      </div>
    </form>
  );
}
