import { useMemo, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useMutation, useQuery } from '@tanstack/react-query';

import { getAge } from '../../../../../common/utils/time';
import { getProgramCycleAssignments } from '../../../../Programming/Programs/api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../http/errors';

import type { LeadEnrollmentTarget } from '../../../api/leads.api';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/contracts/lead.schemas';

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
  const form = useForm<SignUpLeadFormValues>({
    defaultValues: {
      programCycleKey: '',
    },
  });
  const { field: programCycleKeyField } = useController({ control: form.control, name: 'programCycleKey' });
  const draft = form.watch();
  const age = getAge(lead.dateOfBirth);
  const [showAllPrograms, setShowAllPrograms] = useState(false);

  const programCyclesQuery = useQuery({
    queryKey: [...queryKey, 'all-programs'],
    queryFn: ({ signal }) => getProgramCycleAssignments(undefined, {}, { signal }),
    select: rows => rows.filter(programCycle => (
      programCycle.status !== 'completed' && programCycle.enrollmentRequired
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

  /** Finds a visible program cycle by its option key; a hidden or unset key enrolls nowhere. */
  const findProgramCycle = (programCycleKey: string) => visibleProgramCycles.find(
    programCycle => `${programCycle.programId}:${programCycle.cycleId}` === programCycleKey,
  );
  const selectedProgramCycle = findProgramCycle(draft.programCycleKey);
  const youthName = `${lead.youthFirstName} ${lead.youthLastName}`;

  /** Creates the profile with the chosen enrollment; waits for program cycles so a fast Save cannot skip enrollment by accident. */
  const save = useMutation({
    mutationFn: async ({ programCycleKey }: SignUpLeadFormValues) => {
      if (programCyclesQuery.isLoading) throw new Error('Wait for program cycles to load.');

      const programCycle = findProgramCycle(programCycleKey);
      await onSave(programCycle ? { programId: programCycle.programId, cycleId: programCycle.cycleId } : null);
    },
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
    save,
    statusMessages: {
      pending: `Creating youth profile for ${youthName}...`,
      success: selectedProgramCycle
        ? `Youth profile successfully created and added to ${selectedProgramCycle.program} - ${selectedProgramCycle.cycle}.`
        : `Youth profile successfully created for ${youthName}.`,
      error: 'Unable to create youth profile',
    },
    selectProgramCycleKey: programCycleKeyField.onChange,
    selectShowAllPrograms: setShowAllPrograms,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
