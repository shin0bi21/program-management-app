import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../../common/components/Table/Table';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursSortKey } from '../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import HoursModal from '../HoursModal/HoursModal';
import useHoursTable from './hooks/useHoursTable';
import useHoursTableData from './hooks/useHoursTableData';
import { deleteHours } from '../../api/hours.api';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';

interface HoursTableProps {
  queryKey: readonly unknown[];
  filters: HoursFilters;
  preferences: ReturnType<typeof useTablePreferences<HoursSortKey>>;
  selection: ReturnType<typeof useHoursSelection>;
  ready?: boolean;
}

/**
 * Displays filtered Hours rows and saves the changes made from them.
 * @param props.queryKey - Page namespace for Hours queries; the table's rows load under its 'table' key.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, filters, preferences, selection, ready = true,
}: HoursTableProps) {
  const { selectedRecord, selectRecord, updateSelectedRecord, removeSelectedRecord } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  // Rows.
  const query = useHoursTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0;

  // Cache synchronization.
  const refreshOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...queryKey, 'dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['audit', 'hours'] });
  }, [queryClient, queryKey]);

  const syncHours = useCallback((entry: Hours, operation: 'create' | 'update' = 'update') => {
    // Only the server knows where a new row belongs.
    if (operation === 'create') {
      void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] });
    } else {
      replaceInfiniteListRow(queryClient, [...queryKey, 'table'], entry);
    }

    updateSelectedRecord(entry);
    refreshOverview();
  }, [queryClient, queryKey, refreshOverview, updateSelectedRecord]);

  // Add and edit workflows.
  const openAddHoursModal = useCallback(() => {
    openModal(HoursModal, { onSaved: entry => syncHours(entry, 'create') });
  }, [openModal, syncHours]);

  const openEditHoursModal = useCallback((entry: Hours) => {
    openModal(HoursModal, { entry, onSaved: syncHours });
  }, [openModal, syncHours]);

  // Delete workflow (confirmation and removal).
  const requestDelete = useCallback((entry: Hours) => openModal(ConfirmModal, {
    title: 'Delete logged hours',
    message: `Delete these ${entry.categoryLabel.toLowerCase()} hours?`,
    action: 'delete',
    onConfirm: async () => {
      await deleteHours(entry.id);

      removeInfiniteListRow(queryClient, [...queryKey, 'table'], entry.id);
      removeSelectedRecord(entry.id);
      refreshOverview();
    },
  }), [openModal, queryClient, queryKey, refreshOverview, removeSelectedRecord]);

  const columns = useHoursTable({
    actions: { edit: openEditHoursModal, delete: requestDelete },
  });

  return <Table
    label="Hours"
    columns={columns}
    actions={<Button onClick={openAddHoursModal}>+ Add</Button>}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedRecord?.id}
    onRowSelect={selectRecord}
    state={preferences}
  />;
}
