import { useMemo, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';

import { getAge } from '../../../../../common/utils/time';
import { getProgramCycleAssignments } from '../../../../Programming/Programs/api/programCycleAssignments.api';
import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import type { ProgramCycleAssignment } from '../../../../Programming/Programs/types';
import { getErrorMessage } from '../../../../../http/errors';

import type { LeadEnrollmentTarget } from '../../../api/leads.api';
import type { Lead } from '../../../types';

const noProgramCycles: ProgramCycleAssignment[] = [];

interface SignUpLeadFormValues {
  /** `${programId}:${cycleId}` of the chosen enrollment, or '' to sign up without enrolling. */
  programCycleKey: string;
}

export interface UseSignUpLeadModalOptions {
  queryKey: readonly unknown[];
  lead: Lead;
  onSave: (enrollment: LeadEnrollmentTarget | null) => Promise<void>;
}

/**
 * Owns a lead's enrollment choice and delegates profile creation to its opening owner.
 * The opening modal mounts a new instance for each lead.
 * @param options - Current lead, assignment query key, and owner save callback.
 * @example useSignUpLeadModal({ queryKey, lead, onSave })
 */
export default function useSignUpLeadModal({
  queryKey,
  lead,
  onSave,
}: UseSignUpLeadModalOptions) {
  const { control, watch, handleSubmit, setError, formState } = useForm<SignUpLeadFormValues>({
    defaultValues: {
      programCycleKey: '',
    },
  });
  const { field: programCycleKeyField } = useController({ control, name: 'programCycleKey' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const age = getAge(lead.dateOfBirth);
  const [successMessage, setSuccessMessage] = useState('');
  const [showAllPrograms, setShowAllPrograms] = useState(false);

  const programCyclesQuery = useQuery({
    queryKey: [...queryKey, 'all-programs'],
    queryFn: ({ signal }) => getProgramCycleAssignments(undefined, {}, { signal }),
    select: rows => rows.filter(programCycle => (
      programCycle.state !== 'completed' && programCycle.enrollmentRequired
    )),
  });
  const programCycles = programCyclesQuery.data ?? noProgramCycles;

  const visibleProgramCycles = useMemo(() => {
    if (age === null) return [];

    const ageEligible = programCycles.filter(programCycle => (
      (programCycle.minAge == null || age >= programCycle.minAge)
      && (programCycle.maxAge == null || age <= programCycle.maxAge)
    ));
    return showAllPrograms || !lead.recommendedProgramId
      ? ageEligible
      : ageEligible.filter(programCycle => programCycle.programId === lead.recommendedProgramId);
  }, [programCycles, lead.recommendedProgramId, showAllPrograms, age]);

  /**
   * Submits the selected enrollment to the opening owner and reports feedback.
   * Waits for program cycles so a fast Save cannot skip enrollment by accident.
   * @example await submit() // reports save feedback
   */
  const submit = handleSubmit(async ({ programCycleKey }) => {
    if (programCyclesQuery.isLoading) {
      setError('root.submission', { message: 'Wait for program cycles to load.' });
      return;
    }

    const selectedProgramCycle = visibleProgramCycles.find(
      programCycle => `${programCycle.programId}:${programCycle.cycleId}` === programCycleKey,
    );
    const youthName = `${lead.youthFirstName} ${lead.youthLastName}`;
    setSuccessMessage('');

    try {
      const enrollment: LeadEnrollmentTarget | null = selectedProgramCycle
        ? { programId: selectedProgramCycle.programId, cycleId: selectedProgramCycle.cycleId }
        : null;
      await onSave(enrollment);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Unable to create youth profile') });
      return;
    }

    setSuccessMessage(
      selectedProgramCycle
        ? `Youth profile successfully created and added to ${selectedProgramCycle.program} - ${selectedProgramCycle.cycle}.`
        : `Youth profile successfully created for ${youthName}.`,
    );
  });

  return {
    draft,
    programCycles,
    visibleProgramCycles,
    showAllPrograms,
    programCyclesLoading: programCyclesQuery.isLoading,
    programCyclesError: programCyclesQuery.error
      ? getErrorMessage(programCyclesQuery.error, 'Could not load program cycles')
      : undefined,
    submitStatus,
    statusMessages: {
      submitting: `Creating youth profile for ${lead.youthFirstName} ${lead.youthLastName}...`,
      success: successMessage,
      error,
    },
    selectProgramCycleKey: programCycleKeyField.onChange,
    selectShowAllPrograms: setShowAllPrograms,
    submit,
  };
}
