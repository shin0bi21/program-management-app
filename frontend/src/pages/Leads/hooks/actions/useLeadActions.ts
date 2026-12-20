import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import LeadModal from '../../components/LeadModal/LeadModal';
import SignUpLeadModal from '../../components/SignUpLeadModal/SignUpLeadModal';
import { getErrorMessage } from '../../../../http/errors';
import {
  deleteLead,
  setLead,
  setLeadStatus,
  signUpLead,
  type LeadEnrollmentTarget,
} from '../../api/leads.api';
import type { EditableLeadStatus, SetLeadInput, Lead } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import {
  PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY,
  updateProgramCycleAssignments,
} from '../../../Programming/Programs/hooks/actions/programCycleAssignmentCache';

const YOUTH_TABLE_QUERY_KEY = ['youth', 'table'] as const;

const LEAD_SIGNUP_COHORTS_QUERY_KEY = ['lead-signup-programCycles'] as const;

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
  const openModal = useOpenModal();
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

  const saveLead = useCallback(async (input: SetLeadInput, leadId?: Lead['id']) => {
    const saved = await setLead(input, leadId);
    syncLead(saved, leadId ? 'update' : 'create');
  }, [syncLead]);

  const addLead = useCallback(() => openModal(LeadModal, { onSave: saveLead }), [openModal, saveLead]);
  const editLead = useCallback((lead: Lead) => openModal(LeadModal, {
    lead, onSave: input => saveLead(input, lead.id),
  }), [openModal, saveLead]);

  const saveSignUp = useCallback(async (lead: Lead, enrollment: LeadEnrollmentTarget | null) => {
    const saved = await signUpLead(lead.id, enrollment);
    syncLead(saved.lead);
    if (saved.updatedProgramCycle) {
      updateProgramCycleAssignments(queryClient, [saved.updatedProgramCycle]);
    }
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: YOUTH_TABLE_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY }),
    ]);
  }, [queryClient, syncLead]);

  const openSignUp = useCallback((lead: Lead) => openModal(SignUpLeadModal, {
    lead,
    queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY,
    onSave: enrollment => saveSignUp(lead, enrollment),
  }), [openModal, saveSignUp]);

  const setStatus = useCallback(async (lead: Lead, status: EditableLeadStatus) => {
    setActionError(null);

    try {
      const savedLead = await setLeadStatus(lead.id, status);
      syncLead(savedLead);
    } catch (cause) {
      setActionError(getErrorMessage(cause, 'Unable to update lead status.'));
    }
  }, [syncLead]);

  const requestDelete = useCallback((lead: Lead) => openModal(ConfirmModal, {
    title: 'Delete Lead',
    message: `Delete ${lead.youthFirstName} ${lead.youthLastName} and all follow-up notes? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteLead(lead.id);
      removeInfiniteListRow(queryClient, tableQueryKey, lead.id);
      onLeadRemoved?.(lead.id);
    },
  }), [onLeadRemoved, openModal, queryClient, tableQueryKey]);

  return {
    add: addLead,
    edit: editLead,
    delete: requestDelete,
    signUp: openSignUp,
    setStatus,
    actionError,
  };
}
