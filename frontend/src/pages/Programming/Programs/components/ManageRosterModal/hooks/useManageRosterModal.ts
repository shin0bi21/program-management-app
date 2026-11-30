import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { syncProgramCycleAssignmentChanges } from '../../../hooks/actions/programCycleAssignmentCache';
import { setProgramRoster, type ProgramRosterYouth, type RosterMutationResult } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../types';
import { getErrorMessage } from '../../../../../../http/errors';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';

interface UseManageRosterModalOptions {
  assignment: ProgramCycleAssignment;
  youth: ProgramRosterYouth[];
  refresh: () => Promise<void>;
  onSuccess: (result: RosterMutationResult) => void | Promise<void>;
}

/**
 * Owns a loaded roster draft and saves the complete selection only on form submission.
 * @param options - Assignment, loaded candidates, and callbacks that reconcile a committed save.
 * @example Toggling a selected youth edits selectedYouthIds without sending a request.
 */
export function useManageRosterModal({ assignment, youth, refresh, onSuccess }: UseManageRosterModalOptions) {
  const queryClient = useQueryClient();
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: { selectedYouthIds: youth.filter(profile => profile.programCycles.some(
      enrollment => enrollment.programId === assignment.programId && enrollment.cycleId === assignment.cycleId && enrollment.withdrawnOn === null,
    )).map(profile => profile.id) },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const selectedYouthIds = watch('selectedYouthIds');
  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';

  /**
   * Toggles one candidate in the local draft while editing is available.
   * @param youthId - ID of a candidate supplied to this mounted editor.
   * @example Toggling an enrolled youth removes their ID from the pending payload.
   */
  const toggleYouth = (youthId: string) => {
    if (isFormLocked) return;
    const ids = getValues('selectedYouthIds');
    setValue('selectedYouthIds', ids.includes(youthId) ? ids.filter(id => id !== youthId) : [...ids, youthId]);
  };

  /**
   * Saves the complete roster in one request and reconciles the authoritative response.
   * @example await submit() // saves selected youth IDs and refreshes the roster
   */
  const submit = handleSubmit(async ({ selectedYouthIds }) => {
    let saved: RosterMutationResult;
    try {
      saved = await setProgramRoster(assignment, { youthIds: selectedYouthIds });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save roster') });
      return;
    }

    try {
      syncProgramCycleAssignmentChanges(queryClient, { updatedProgramCycles: [saved.programCycle], updatedYouth: saved.updatedYouth, createdProgramCycles: [], removedProgramCycles: [] });
      await Promise.all([refresh(), onSuccess(saved)]);
    } catch {
      setError('root.submission', { message: 'Roster saved, but it could not refresh. Reload to see the changes.' });
      return;
    }
  });

  return {
    selectedYouthIds,
    toggleYouth,
    submit,
    submitStatus,
    statusMessages: {
      submitting: 'Saving roster...',
      success: 'Roster saved.',
      error,
    },
    isFormLocked,
  };
}
