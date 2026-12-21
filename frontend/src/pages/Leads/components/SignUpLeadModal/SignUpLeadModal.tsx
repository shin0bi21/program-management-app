import { formatShortDate } from '../../../../common/utils/date';
import FloatingSelect from '../../../../common/components/FloatingSelect/FloatingSelect';
import Button from '../../../../common/components/Button/Button';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';

import type { Lead } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { ProgramCycleAssignment } from '../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { LeadEnrollmentTarget } from '../../api/leads.api';
import useSignUpLeadModal from './hooks/useSignUpLeadModal';

import './SignUpLeadModal.css';

export interface SignUpLeadModalProps {
  queryKey: readonly unknown[];
  lead: Lead;
  onSave: (enrollment: LeadEnrollmentTarget | null) => Promise<void>;
}

type Enrollment = ProgramCycleAssignment | null;

/** Signs up the supplied lead, optionally enrolling the youth in a program cycle. */
export default function SignUpLeadModal(data: SignUpLeadModalProps) {
  return <Modal
    data={data}
    title="Sign Up Lead"
    maxWidth="600px"
    content={SignUpLeadForm}
    onSave={(cycle: Enrollment) => data.onSave(cycle ? { programId: cycle.programId, cycleId: cycle.cycleId } : null)}
    successMessage={({ lead }, cycle) => cycle
      ? `Youth profile successfully created and added to ${cycle.program} - ${cycle.cycle}.`
      : `Youth profile successfully created for ${lead.youthFirstName} ${lead.youthLastName}.`}
  />;
}

/** Loads enrollment options and submits the selection once they settle. */
function SignUpLeadForm(props: ModalContentProps<SignUpLeadModalProps, Enrollment>) {
  const form = useSignUpLeadModal(props.data);

  const programCycleOptions = [
    { id: '', label: 'Do not enroll yet' },
    ...form.visibleProgramCycles.map(programCycle => ({
      id: `${programCycle.programId}:${programCycle.cycleId}`,
      label: `${programCycle.program} — ${programCycle.cycle} · ${formatShortDate(programCycle.startsOn)}–${formatShortDate(programCycle.endsOn)}`,
    })),
  ];

  return <form
    id={props.formId}
    ref={form.programCyclesLoading ? undefined : props.formRef}
    className="sign-up-lead-form"
    onSubmit={form.handleSubmit(props.onSave)}
  >
    <section className="sign-up-lead-summary" aria-labelledby="sign-up-lead-name">
      <h3 id="sign-up-lead-name">
        {props.data.lead.youthFirstName} {props.data.lead.youthLastName}
      </h3>
      <dl className="sign-up-lead-details">
        <div>
          <dt>Date of Birth</dt>
          <dd>{props.data.lead.dateOfBirth ? formatShortDate(props.data.lead.dateOfBirth) : '—'}</dd>
        </div>
        <div>
          <dt>Eligible Program</dt>
          <dd>{props.data.lead.recommendedProgram || 'Not available'}</dd>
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
        loading={form.programCyclesLoading}
      />
      {form.programCyclesError && <p className="form-error" role="alert">{form.programCyclesError}</p>}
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
  </form>;
}
