import { useController, useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { syncProgramCycleAssignmentChanges } from '../../../hooks/actions/programCycleAssignmentCache';
import { setProgramRoster, type RosterMutationResult } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../types';
import type { useProgramRoster } from './useProgramRoster';
import { getErrorMessage } from '../../../../../../http/errors';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';

export interface UseManageRosterModalOptions {
  assignment: ProgramCycleAssignment;
  roster: Pick<ReturnType<typeof useProgramRoster>, 'youth' | 'refresh'>;
  onSuccess: (result: RosterMutationResult) => void | Promise<void>;
}

/**
 * Owns a loaded roster draft and saves the complete selection only on form submission.
 * @param options - Assignment, loaded roster candidates with their refresh, and the callback that reconciles a committed save.
 * @example useManageRosterModal({ assignment, roster, onSuccess }) // draft.youthIds starts with the enrolled youth
 */
export default function useManageRosterModal({ assignment, roster, onSuccess }: UseManageRosterModalOptions) {
  const queryClient = useQueryClient();
  const { control, watch, handleSubmit, setError, formState } = useForm({
    defaultValues: { youthIds: roster.youth.filter(profile => profile.programCycles.some(
      enrollment => enrollment.programId === assignment.programId && enrollment.cycleId === assignment.cycleId && enrollment.withdrawnOn === null,
    )).map(profile => profile.id) },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { field: youthIdsField } = useController({ control, name: 'youthIds' });
  const draft = watch();

  /**
   * Saves the complete roster in one request and reconciles the authoritative response.
   * @example await submit() // saves selected youth IDs and refreshes the roster
   */
  const submit = handleSubmit(async ({ youthIds }) => {
    let saved: RosterMutationResult;
    try {
      saved = await setProgramRoster(assignment, { youthIds });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save roster') });
      return;
    }

    try {
      syncProgramCycleAssignmentChanges(queryClient, { updatedProgramCycles: [saved.programCycle], updatedYouth: saved.updatedYouth, removedProgramCycles: [] });
      await Promise.all([roster.refresh(), onSuccess(saved)]);
    } catch {
      setError('root.submission', { message: 'Roster saved, but it could not refresh. Reload to see the changes.' });
      return;
    }
  });

  return {
    draft,
    submitStatus,
    statusMessages: {
      submitting: 'Saving roster...',
      success: 'Roster saved.',
      error,
    },
    selectYouthIds: youthIdsField.onChange,
    submit,
  };
}
