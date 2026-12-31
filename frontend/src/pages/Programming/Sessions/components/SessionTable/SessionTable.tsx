import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../../common/components/Table/Table';
import { formatShortDate } from '../../../../../common/utils/date';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionSortKey } from '../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import SessionModal from '../SessionModal/SessionModal';
import useSessionTable from './hooks/useSessionTable';
import useSessionTableData from './hooks/useSessionTableData';
import { deleteSession } from '../../api/sessions.api';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

interface SessionTableProps {
  queryKey: readonly unknown[];
  canWrite: boolean;
  filters: SessionFilters;
  preferences: ReturnType<typeof useTablePreferences<SessionSortKey>>;
  selection: Pick<
    ReturnType<typeof useSessionSelection>,
    'selectedProgramId' | 'selectedSessionId' | 'selectSession' | 'syncSelectedSession' | 'removeSelectedSession'
  >;
  ready?: boolean;
}

/**
 * Displays paginated sessions and saves the changes made from them.
 * @param props.queryKey - Page namespace for session queries; the table's rows load under its 'table' key.
 * @param props.selection - Shared session selection, told about each saved or deleted session.
 * @example <SessionTable filters={filters} {...viewProps} />
 */
export default function SessionTable({
  queryKey,
  canWrite,
  filters,
  preferences,
  selection,
  ready = true,
}: SessionTableProps) {
  const { selectedProgramId, syncSelectedSession, removeSelectedSession } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  // Rows.
  const query = useSessionTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.programIds.length > 0
    || filters.sessionTypes.length > 0
    || filters.statuses.length > 0;

  // Cache synchronization.
  const syncUpdatedSession = useCallback((session: Session, previousDate: string) => {
    replaceInfiniteListRow(queryClient, [...queryKey, 'table'], session);
    syncSelectedSession(session);
    if (session.date !== previousDate) {
      void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] });
      void queryClient.invalidateQueries({ queryKey: [...queryKey, session.id, 'roster'] });
    }
  }, [queryClient, queryKey, syncSelectedSession]);

  // Add and edit workflows.
  const add = useCallback(() => {
    openModal(SessionModal, {
      context: { programId: selectedProgramId ?? undefined },
      onSaved: () => void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] }),
    });
  }, [openModal, queryClient, queryKey, selectedProgramId]);

  const edit = useCallback((session: Session) => {
    openModal(SessionModal, { session, onSaved: saved => syncUpdatedSession(saved, session.date) });
  }, [openModal, syncUpdatedSession]);

  // Delete workflow (confirmation and removal).
  const remove = useCallback((session: Session) => openModal(ConfirmModal, {
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteSession(session.id);

      removeInfiniteListRow(queryClient, [...queryKey, 'table'], session.id);
      removeSelectedSession(session.id);
    },
  }), [openModal, queryClient, queryKey, removeSelectedSession]);

  const columns = useSessionTable({ canWrite, actions: { edit, delete: remove } });

  return <Table
    label="Sessions"
    columns={columns}
    actions={canWrite && <Button onClick={add}>+ Add</Button>}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedSessionId}
    onRowSelect={selection.selectSession}
    state={preferences}
  />;
}
