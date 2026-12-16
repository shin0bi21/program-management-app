import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import type { ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import type { HoursReferenceData } from '../../api/hours.api';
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
 * Saved entries and contextual staff targets lock staff; other additions default to the signed-in staff member.
 * Callers mount this modal only while open (e.g. `{target && <HoursModal key={targetKey} target={target} ... />}`).
 * @param props - Supplied entry/context, page references, and save/close callbacks.
 * @example <HoursModal target={{ mode: 'edit', item }} {...options} />
 */
export default function HoursModal(props: HoursModalProps) {
  const form = useHoursModal(props);
  const isSessionEntry = form.draft.type === 'session';
  const isRegularEntry = form.draft.type === 'regular';
  const isEdit = props.target.mode === 'edit';
  const addContext = props.target.mode === 'add' ? props.target.context : undefined;
  const staffLocked = props.target.mode !== 'add' || Boolean(addContext?.staffId);
  const sessionDateLocked = isSessionEntry && (isEdit || Boolean(addContext?.date));
  let sessionPlaceholder = form.sessionOptions.length ? 'Select session' : 'No sessions on this date';
  if (form.sessionsLoading) sessionPlaceholder = 'Loading sessions…';

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={isEdit ? 'Edit Logged Hours' : 'Log Hours'}
      maxWidth="620px"
      formId="hours-form"
      status={form.submitStatus}
      action={form.action}
      statusMessages={form.statusMessages}
    >
      <form id="hours-form" className="hours-form" onSubmit={form.submit}>
        <div className="hours-form__staff">
          <FormField id="hours-staff" label="Staff member">
            <FloatingSelect
              id="hours-staff"
              value={form.draft.staffId}
              options={props.staff.map(({ id, name }) => ({ id, label: name }))}
              onChange={form.selectStaffId}
              placeholder="Select staff member"
              ariaLabel="Staff member"
              disabled={props.staff.length === 0 || staffLocked}
            />
          </FormField>
        </div>

        {isSessionEntry && (
          <div className="hours-form__source">
            <FormField id="hours-session" label="Session *" error={form.sessionsError}>
              <FloatingSelect
                id="hours-session"
                value={form.draft.sessionId}
                options={form.sessionOptions.map(({ id, title }) => ({ id, label: title }))}
                onChange={form.selectSessionId}
                placeholder={sessionPlaceholder}
                ariaLabel="Session"
                disabled={form.sessionsLoading}
              />
            </FormField>
          </div>
        )}

        {isRegularEntry && <>
          <FormField id="hours-program" label="Program *">
            <FloatingSelect
              id="hours-program"
              value={form.draft.programId}
              options={props.programs.map(({ id, title }) => ({ id, label: title }))}
              onChange={form.selectProgramId}
              placeholder="Select a program"
              ariaLabel="Program"
            />
          </FormField>

          <FormField id="hours-category" label="Category *">
            <FloatingSelect
              id="hours-category"
              value={form.draft.category}
              options={props.categories.map(({ id, name }) => ({ id, label: name }))}
              onChange={form.selectCategory}
              ariaLabel="Category"
            />
          </FormField>
        </>}

        <FormField id="hours-date" label="Date">
          <input
            id="hours-date"
            type="date"
            {...form.register('date', { onChange: () => form.selectSessionId('') })}
            required
            disabled={sessionDateLocked}
          />
        </FormField>

        <FormField id="hours-duration" label="Hours">
          <input
            id="hours-duration"
            type="number"
            min="0.25"
            max="24"
            step="0.25"
            {...form.register('hours')}
            required
          />
        </FormField>

        <div className="hours-form__note">
          <FormField id="hours-note" label="Note">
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
    </Modal>
  );
}
