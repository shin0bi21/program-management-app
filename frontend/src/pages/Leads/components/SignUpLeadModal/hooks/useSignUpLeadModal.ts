import { getAge } from '../../../../../common/utils/time';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';

import { getProgramCycleAssignments } from '../../../../Programming/Programs/api/programCycleAssignments.api';
import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import type { ProgramCycleAssignment } from '../../../../Programming/Programs/types';
import { getErrorMessage } from '../../../../../http/errors';

import { signUpLead } from '../../../api/leads.api';
import type { Lead } from '../../../types';
import type { LeadSignUpResult } from '../../../api/leads.api';
import { outreachFormSchema } from '../../../../../common/features/OutreachForm/outreachFormSchema';

export type LeadNoteCategory = 'general' | 'health' | 'preference';

const noProgramCycles: ProgramCycleAssignment[] = [];

interface UseSignUpLeadModalOptions {
  queryKey: readonly unknown[];
  lead: Lead;
  onSuccess: (result: LeadSignUpResult) => void | Promise<void>;
}

/**
 * Owns a lead's enrollment draft and creates a youth profile after validating its birth date.
 * The opening modal mounts a new instance for each lead.
 * @param options - Current lead, assignment query key, and authoritative save callback.
 * @example useSignUpLeadModal({ queryKey, lead, onSuccess })
 */
export default function useSignUpLeadModal({
  queryKey,
  lead,
  onSuccess,
}: UseSignUpLeadModalOptions) {
  const { watch, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: {
      dateOfBirth: lead.dateOfBirth ?? '',
      selectedPairKey: '',
      noteCategory: '' as LeadNoteCategory | '',
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { dateOfBirth, selectedPairKey, noteCategory } = watch();
  const age = getAge(dateOfBirth);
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
    if (!outreachFormSchema.shape.dateOfBirth.safeParse(dateOfBirth).success) return [];

    const ageEligible = programCycles.filter(programCycle => (
      typeof age === 'number'
      && (programCycle.minAge == null || age >= programCycle.minAge)
      && (programCycle.maxAge == null || age <= programCycle.maxAge)
    ));
    return showAllPrograms || !lead.recommendedProgramId || dateOfBirth !== lead.dateOfBirth
      ? ageEligible
      : ageEligible.filter(programCycle => programCycle.programId === lead.recommendedProgramId);
  }, [programCycles, lead, showAllPrograms, age, dateOfBirth]);

  /**
   * Revalidates the current draft and creates the profile before refreshing its owner.
   * @example await submit() // reports validation, save, or refresh feedback
   */
  const submit = handleSubmit(async ({ dateOfBirth, selectedPairKey, noteCategory }) => {
    const birthDateResult = outreachFormSchema.shape.dateOfBirth.safeParse(dateOfBirth);
    if (!birthDateResult.success) {
      setError('root.submission', { message: birthDateResult.error.issues[0].message });
      return;
    }
    if (lead.notes?.trim() && !noteCategory) {
      setError('root.submission', { message: 'Choose a type for the intake note.' });
      return;
    }

    const selectedProgramCycle = visibleProgramCycles.find(programCycle => `${programCycle.programId}:${programCycle.cycleId}` === selectedPairKey);
    const youthName = `${lead.youthFirstName} ${lead.youthLastName}`;
    setSuccessMessage('');

    let saved: LeadSignUpResult;
    try {
      const enrollment = selectedProgramCycle
        ? { programId: selectedProgramCycle.programId, cycleId: selectedProgramCycle.cycleId }
        : null;
      const intakeNoteCategory = lead.notes?.trim() && noteCategory ? noteCategory : undefined;
      saved = await signUpLead(lead.id, enrollment, intakeNoteCategory, dateOfBirth);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Unable to create youth profile') });
      return;
    }

    let refreshFailed = false;
    try {
      await onSuccess(saved);
    } catch {
      refreshFailed = true;
    }

    let nextSuccessMessage = `Youth profile successfully created for ${youthName}.`;
    if (selectedProgramCycle) {
      nextSuccessMessage = `Youth profile successfully created and added to ${selectedProgramCycle.program} - ${selectedProgramCycle.cycle}.`;
    }
    if (refreshFailed) {
      nextSuccessMessage = 'Youth profile was created, but the page could not refresh. Reload to see it.';
    }

    setSuccessMessage(nextSuccessMessage);
  });

  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';
  const statusMessages = {
    submitting: `Creating youth profile for ${lead.youthFirstName} ${lead.youthLastName}...`,
    success: successMessage,
    error,
  };

  return {
    dateOfBirth,
    age,
    changeDateOfBirth: (value: string) => {
      setValue('dateOfBirth', value);
      setValue('selectedPairKey', '');
    },
    selectedPairKey,
    selectProgramCycle: (key: string) => setValue('selectedPairKey', key),
    noteCategory,
    selectNoteCategory: (category: LeadNoteCategory) => setValue('noteCategory', category),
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
