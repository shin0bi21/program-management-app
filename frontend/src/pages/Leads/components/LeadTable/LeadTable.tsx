import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import MessageOverlay from '../../../../common/components/MessageOverlay/MessageOverlay';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../common/components/Table/Table';
import type { EditableLeadStatus, Lead, LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadSortKey } from '../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';
import LeadModal from '../LeadModal/LeadModal';
import SignUpLeadModal from '../SignUpLeadModal/SignUpLeadModal';
import useLeadTable from './hooks/useLeadTable';
import useLeadTableData from './hooks/useLeadTableData';
import { deleteLead, setLeadStatus } from '../../api/leads.api';
import { getErrorMessage } from '../../../../http/errors';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type useLeadSelection from '../../hooks/selection/useLeadSelection';

const LEAD_SIGNUP_COHORTS_QUERY_KEY = ['lead-signup-programCycles'] as const;

interface LeadTableProps {
  queryKey: readonly unknown[];
  canWrite: boolean;
  filters: LeadFilters;
  selection: Pick<
    ReturnType<typeof useLeadSelection>,
    'selectedLeadId' | 'selectLead' | 'updateSelectedLead' | 'removeSelectedLead'
  >;
  preferences: ReturnType<typeof useTablePreferences<LeadSortKey>>;
  ready?: boolean;
}

/**
 * Displays filtered lead rows and saves the changes made from them.
 * @param props.queryKey - Page namespace for lead queries; the table's rows load under its 'table' key.
 * @example <LeadTable {...tableProps} filters={filters} />
 */
export default function LeadTable({
  queryKey, canWrite, filters, preferences, selection, ready = true,
}: LeadTableProps) {
  const { updateSelectedLead, removeSelectedLead } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [actionError, setActionError] = useState<string | null>(null);

  // Rows.
  const query = useLeadTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search.trim()
    || filters.statuses.length
    || filters.programIds.length
    || filters.submitterRoles.length,
  );

  // Cache synchronization.
  const syncLead = useCallback((lead: Lead) => {
    setActionError(null);
    updateSelectedLead(lead);
    replaceInfiniteListRow(queryClient, [...queryKey, 'table'], lead);
  }, [queryClient, queryKey, updateSelectedLead]);

  // Edit and sign-up workflows.
  const editLead = useCallback((lead: Lead) => openModal(LeadModal, {
    lead, onSaved: syncLead,
  }), [openModal, syncLead]);

  const openSignUp = useCallback((lead: Lead) => openModal(SignUpLeadModal, {
    lead,
    queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY,
    onSaved: syncLead,
  }), [openModal, syncLead]);

  // Status changes.
  const setStatus = useCallback(async (lead: Lead, status: EditableLeadStatus) => {
    setActionError(null);

    try {
      const savedLead = await setLeadStatus(lead.id, status);
      syncLead(savedLead);
    } catch (cause) {
      setActionError(getErrorMessage(cause, 'Unable to update lead status.'));
    }
  }, [syncLead]);

  // Delete workflow (confirmation and removal).
  const requestDelete = useCallback((lead: Lead) => openModal(ConfirmModal, {
    title: 'Delete Lead',
    message: `Delete ${lead.youthFirstName} ${lead.youthLastName} and all follow-up notes? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteLead(lead.id);
      removeInfiniteListRow(queryClient, [...queryKey, 'table'], lead.id);
      removeSelectedLead(lead.id);
    },
  }), [openModal, queryClient, queryKey, removeSelectedLead]);

  const columns = useLeadTable({
    canWrite,
    actions: { edit: editLead, delete: requestDelete, signUp: openSignUp, setStatus },
  });

  return <>
    <MessageOverlay messages={[actionError]} />
    <Table
      label="Leads"
      columns={columns}
      query={query}
      filtered={hasFilters}
      selectedKey={selection.selectedLeadId}
      onRowSelect={selection.selectLead}
      state={preferences}
    />
  </>;
}
