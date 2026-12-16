import { formatShortDate } from '../../../../common/utils/date';
import FloatingSelect from '../../../../common/components/FloatingSelect/FloatingSelect';
import Button from '../../../../common/components/Button/Button';
import Modal from '../../../../common/components/Modal/Modal';

import useSignUpLeadModal, { type UseSignUpLeadModalOptions } from './hooks/useSignUpLeadModal';

import './SignUpLeadModal.css';

interface SignUpLeadModalProps extends UseSignUpLeadModalOptions {
  onClose: () => void;
}

/**
 * Owns one lead's program enrollment choice until signup completes or closes.
 * Callers mount this modal only while open (e.g. `{target && <SignUpLeadModal key={target.id} ... />}`).
 * @param props - Saved lead, assignment-query scope, and close/save actions.
 * @example <SignUpLeadModal queryKey={queryKey} lead={lead} onClose={close} onSave={save} />
 */
export default function SignUpLeadModal(props: SignUpLeadModalProps) {
  const form = useSignUpLeadModal(props);

  const programCycleOptions = [
    { id: '', label: 'Do not enroll yet' },
    ...form.visibleProgramCycles.map(programCycle => ({
      id: `${programCycle.programId}:${programCycle.cycleId}`,
      label: `${programCycle.program} — ${programCycle.cycle} · ${formatShortDate(programCycle.startsOn)}–${formatShortDate(programCycle.endsOn)}`,
    })),
  ];

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title="Sign Up Lead"
      status={form.submitStatus === 'idle' && form.programCyclesError ? 'error' : form.submitStatus}
      statusMessages={{
        ...form.statusMessages,
        error: form.submitStatus === 'idle' ? form.programCyclesError : form.statusMessages.error,
      }}
      maxWidth="600px"
      formId="sign-up-lead-form"
    >
      <form
        id="sign-up-lead-form"
        className="sign-up-lead-form"
        onSubmit={form.submit}
      >
        <section className="sign-up-lead-summary" aria-labelledby="sign-up-lead-name">
          <h3 id="sign-up-lead-name">
            {props.lead.youthFirstName} {props.lead.youthLastName}
          </h3>
          <dl className="sign-up-lead-details">
            <div>
              <dt>Date of Birth</dt>
              <dd>{props.lead.dateOfBirth ? formatShortDate(props.lead.dateOfBirth) : '—'}</dd>
            </div>
            <div>
              <dt>Eligible Program</dt>
              <dd>{props.lead.recommendedProgram || 'Not available'}</dd>
            </div>
          </dl>
        </section>

        <section className="sign-up-lead-enrollment" aria-labelledby="sign-up-lead-enrollment-title">
          <h3 id="sign-up-lead-enrollment-title">Program and cycle enrollment</h3>
          <FloatingSelect
            id="sign-up-programCycle"
            ariaLabel="Program and cycle enrollment"
            value={form.draft.programCycleKey}
            onChange={form.selectProgramCycleKey}
            options={programCycleOptions}
            placeholder={form.programCyclesLoading ? 'Loading program cycles...' : 'Do not enroll yet'}
            disabled={form.programCyclesLoading}
          />
          <Button type="button" size="sm" variant="secondary" onClick={() => form.selectShowAllPrograms(!form.showAllPrograms)} disabled={form.programCyclesLoading}>
            {form.showAllPrograms ? 'Show eligible program' : 'View all programs'}
          </Button>
          {!form.programCyclesLoading && form.visibleProgramCycles.length === 0 && (
            <p className="sign-up-lead-empty">
              {form.programCycles.length
                ? 'No program cycles match this youth’s age. Create the profile now and manage enrollment later.'
                : 'No eligible program cycles are available. The youth profile can still be created.'}
            </p>
          )}
        </section>
      </form>
    </Modal>
  );
}
