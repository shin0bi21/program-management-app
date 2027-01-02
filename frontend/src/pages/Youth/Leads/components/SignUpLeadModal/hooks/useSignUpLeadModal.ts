import { useMemo, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';

import { getAge } from '../../../../../../common/utils/time';
import { getProgramCycleAssignments } from '../../../../../Programming/Programs/api/programCycleAssignments.api';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { getErrorMessage } from '../../../../../../http/errors';

const noProgramCycles: ProgramCycleAssignment[] = [];

export interface UseSignUpLeadModalOptions {
  queryKey: readonly unknown[];
  lead: Lead;
}

interface SignUpLeadFormValues {
  /** `${programId}:${cycleId}` of the chosen enrollment, or '' to sign up without enrolling. */
  programCycleKey: string;
}

/** Loads program cycles and resolves the selected enrollment from the mounted form. */
export default function useSignUpLeadModal({ queryKey, lead }: UseSignUpLeadModalOptions) {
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
    queryFn: ({ signal }) => getProgramCycleAssignments({ signal }),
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
  return {
    draft,
    programCycles,
    visibleProgramCycles,
    showAllPrograms,
    programCyclesLoading: programCyclesQuery.isLoading,
    programCyclesError: programCyclesQuery.error
      ? getErrorMessage(programCyclesQuery.error, 'Could not load program cycles')
      : undefined,
    selectProgramCycleKey: programCycleKeyField.onChange,
    selectShowAllPrograms: setShowAllPrograms,
    handleSubmit: (onSubmit: (cycle: ProgramCycleAssignment | null) => void) => form.handleSubmit(({ programCycleKey }) => {
      onSubmit(findProgramCycle(programCycleKey) ?? null);
    }),
  };
}
