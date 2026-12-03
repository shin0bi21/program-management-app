import type { ReactElement } from 'react';
import { formatShortDate } from '../../../../common/utils/date';
import FloatingSelect from '../../../../common/components/FloatingSelect/FloatingSelect';
import Button from '../../../../common/components/Button/Button';
import Modal from '../../../../common/components/Modal/Modal';

import type { Lead } from '../../types';
import type { LeadEnrollmentTarget } from '../../api/leads.api';

import useSignUpLeadModal from './hooks/useSignUpLeadModal';

import './SignUpLeadModal.css';

interface SignUpLeadModalProps {
  queryKey: readonly unknown[];
  lead: Lead;
  onClose: () => void;
  onSave: (enrollment: LeadEnrollmentTarget | null) => Promise<void>;
}

/**
 * Owns one lead's program enrollment choice until signup completes or closes.
 * Callers mount this modal only while open (e.g. `{target && <SignUpLeadModal key={target.id} ... />}`).
 * @param props - Saved lead, assignment-query scope, and close/save actions.
 * @example <SignUpLeadModal queryKey={queryKey} lead={lead} onClose={close} onSave={save} />
 */
export default function SignUpLeadModal({ queryKey, lead, onClose, onSave }: SignUpLeadModalProps): ReactElement {
  const workflow = useSignUpLeadModal({
    queryKey,
    lead,
    onSave,
  });

  const programCycleOptions = [
    { id: '', label: 'Do not enroll yet' },
    ...workflow.visibleProgramCycles.map(programCycle => ({
      id: `${programCycle.programId}:${programCycle.cycleId}`,
      label: `${programCycle.program} — ${programCycle.cycle} · ${formatShortDate(programCycle.startsOn)}–${formatShortDate(programCycle.endsOn)}`,
    })),
  ];
  const modalStatus = workflow.submitStatus === 'idle' && workflow.loadError
    ? 'error'
    : workflow.submitStatus;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Sign Up Lead"
      status={modalStatus}
      statusMessages={{
        ...workflow.statusMessages,
        error: workflow.submitStatus === 'idle' ? workflow.loadError : workflow.statusMessages.error,
      }}
      maxWidth="600px"
      formId="sign-up-lead-form"
      submitDisabled={workflow.loading}
    >
      <form
        id="sign-up-lead-form"
        className="sign-up-lead-form"
        onSubmit={workflow.submit}
      >
        <section className="sign-up-lead-summary" aria-labelledby="sign-up-lead-name">
          <h3 id="sign-up-lead-name">
            {lead.youthFirstName} {lead.youthLastName}
          </h3>
          <dl className="sign-up-lead-details">
            <div>
              <dt>Date of Birth</dt>
              <dd>{lead.dateOfBirth ? formatShortDate(lead.dateOfBirth) : '—'}</dd>
            </div>
            <div>
              <dt>Eligible Program</dt>
              <dd>{lead.recommendedProgram || 'Not available'}</dd>
            </div>
          </dl>
        </section>

        <section className="sign-up-lead-enrollment" aria-labelledby="sign-up-lead-enrollment-title">
          <h3 id="sign-up-lead-enrollment-title">Program and cycle enrollment</h3>
          <FloatingSelect
            id="sign-up-programCycle"
            ariaLabel="Program and cycle enrollment"
            value={workflow.selectedPairKey}
            onChange={workflow.selectProgramCycle}
            options={programCycleOptions}
            placeholder={workflow.loading ? 'Loading program cycles...' : 'Do not enroll yet'}
            disabled={workflow.loading || workflow.isFormLocked}
          />
          <Button type="button" size="sm" variant="secondary" onClick={() => workflow.setShowAllPrograms(!workflow.showAllPrograms)} disabled={workflow.loading || workflow.isFormLocked}>
            {workflow.showAllPrograms ? 'Show eligible program' : 'View all programs'}
          </Button>
          {!workflow.loading && workflow.visibleProgramCycles.length === 0 && (
            <p className="sign-up-lead-empty">
              {workflow.programCycles.length
                ? 'No program cycles match this youth’s age. Create the profile now and manage enrollment later.'
                : 'No eligible program cycles are available. The youth profile can still be created.'}
            </p>
          )}
        </section>
      </form>
    </Modal>
  );
}
