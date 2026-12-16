import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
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
  selectedPairKey: string;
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
  const { watch, setValue, handleSubmit, setError, formState } = useForm<SignUpLeadFormValues>({
    defaultValues: {
      selectedPairKey: '',
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { selectedPairKey } = watch();
  const age = getAge(lead.dateOfBirth);
  const [successMessage, setSuccessMessage] = useState('');
  const [showAllPrograms, setShowAllPrograms] = useState(false);

  const {
    data: programCycles = noProgramCycles,
    error: programCyclesError,
    isLoading: loading,
  } = useQuery({
    queryKey: [...queryKey, 'all-programs'],
    queryFn: ({ signal }) => getProgramCycleAssignments(undefined, {}, { signal }),
    select: rows => rows.filter(programCycle => (
      programCycle.state !== 'completed' && programCycle.enrollmentRequired
    )),
  });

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
   * @example await submit() // reports save feedback
   */
  const submit = handleSubmit(async ({ selectedPairKey }) => {
    const selectedProgramCycle = visibleProgramCycles.find(
      programCycle => `${programCycle.programId}:${programCycle.cycleId}` === selectedPairKey,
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

  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';
  const statusMessages = {
    submitting: `Creating youth profile for ${lead.youthFirstName} ${lead.youthLastName}...`,
    success: successMessage,
    error,
  };

  return {
    selectedPairKey,
    selectProgramCycle: (key: string) => setValue('selectedPairKey', key),
    programCycles,
    visibleProgramCycles,
    showAllPrograms,
    setShowAllPrograms,
    loading,
    loadError: programCyclesError
      ? getErrorMessage(programCyclesError, 'Unable to load program cycles')
      : '',
    submitStatus,
    statusMessages,
    isFormLocked,
    submit,
  };
}
