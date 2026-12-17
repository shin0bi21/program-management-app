import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import type { ConfirmAction } from '../../../../common/components/ConfirmModal/types';
import { getErrorMessage } from '../../../../http/errors';
import {
  deleteLead,
  setLead,
  setLeadStatus,
  signUpLead,
  type LeadEnrollmentTarget,
} from '../../api/leads.api';
import type { EditableLeadStatus, SetLeadInput } from '../../../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { Lead } from '../../types';
import {
  PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY,
  updateProgramCycleAssignments,
} from '../../../Programming/Programs/hooks/actions/programCycleAssignmentCache';

const YOUTH_TABLE_QUERY_KEY = ['youth', 'table'] as const;

type LeadModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; lead: Lead };

interface UseLeadActionsOptions {
  tableQueryKey: readonly unknown[];
  onLeadRemoved?: (leadId: Lead['id']) => void;
  onLeadSynced?: (lead: Lead) => void;
}

/**
 * Coordinates lead modal/confirmation workflows, lifecycle mutations, and cache reconciliation.
 * @param options - Lead table scope and selected-row update callbacks.
 * @example actions.setStatus(lead, 'contacted') // updates the loaded lead row
 */
export default function useLeadActions({
  tableQueryKey,
  onLeadRemoved,
  onLeadSynced,
}: UseLeadActionsOptions) {
  const queryClient = useQueryClient();
  const [leadModalTarget, setLeadModalTarget] = useState<LeadModalTarget | null>(null);
  const [signUpTarget, setSignUpTarget] = useState<Lead | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const syncLead = useCallback((lead: Lead, operation: 'create' | 'update' = 'update') => {
    setActionError(null);
    onLeadSynced?.(lead);
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: tableQueryKey });
    } else {
      replaceInfiniteListRow(queryClient, tableQueryKey, lead);
    }
  }, [onLeadSynced, queryClient, tableQueryKey]);

  const addLead = useCallback(() => setLeadModalTarget({ mode: 'add' }), []);
  const editLead = useCallback((lead: Lead) => setLeadModalTarget({ mode: 'edit', lead }), []);
  const closeLeadModal = useCallback(() => setLeadModalTarget(null), []);
  const saveLead = useCallback(async (input: SetLeadInput) => {
    const leadId = leadModalTarget?.mode === 'edit' ? leadModalTarget.lead.id : undefined;
    const saved = await setLead(input, leadId);
    syncLead(saved, leadId ? 'update' : 'create');
  }, [leadModalTarget, syncLead]);

  const openSignUp = useCallback((lead: Lead) => setSignUpTarget(lead), []);
  const closeSignUp = useCallback(() => setSignUpTarget(null), []);
  const saveSignUp = useCallback(async (enrollment: LeadEnrollmentTarget | null) => {
    if (!signUpTarget) return;

    const saved = await signUpLead(signUpTarget.id, enrollment);
    syncLead(saved.lead);
    if (saved.updatedProgramCycle) {
      updateProgramCycleAssignments(queryClient, [saved.updatedProgramCycle]);
    }
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: YOUTH_TABLE_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY }),
    ]);
  }, [queryClient, signUpTarget, syncLead]);

  const setStatus = useCallback(async (lead: Lead, status: EditableLeadStatus) => {
    setActionError(null);

    try {
      const savedLead = await setLeadStatus(lead.id, status);
      syncLead(savedLead);
    } catch (cause) {
      setActionError(getErrorMessage(cause, 'Unable to update lead status.'));
    }
  }, [syncLead]);

  const requestDelete = useCallback((lead: Lead) => setConfirmAction({
    title: 'Delete Lead',
    message: `Delete ${lead.youthFirstName} ${lead.youthLastName} and all follow-up notes? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteLead(lead.id);
      removeInfiniteListRow(queryClient, tableQueryKey, lead.id);
      onLeadRemoved?.(lead.id);
    },
  }), [onLeadRemoved, queryClient, tableQueryKey]);

  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  return {
    add: addLead,
    edit: editLead,
    delete: requestDelete,
    signUp: openSignUp,
    setStatus,
    leadModal: {
      target: leadModalTarget,
      save: saveLead,
      close: closeLeadModal,
    },
    signUpModal: {
      target: signUpTarget,
      save: saveSignUp,
      close: closeSignUp,
    },
    confirmation: {
      action: confirmAction,
      close: closeConfirmation,
    },
    actionError,
  };
}
