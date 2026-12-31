import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../common/components/Button/Button';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import Table from '../../../../common/components/Table/Table';
import type { YouthFilters, YouthProfile } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthSortKey } from '../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';
import useProfileNotes from '../ProfileNotes/useProfileNotes';
import YouthModal from '../YouthModal/YouthModal';
import useYouthTable from './hooks/useYouthTable';
import useYouthTableData from './hooks/useYouthTableData';
import { replaceInfiniteListRow } from '../../../../query/infiniteListCache';
import type useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import type { useYouthSelection } from '../../hooks/selection/useYouthSelection';

interface YouthTableProps {
  queryKey: readonly unknown[];
  canWrite: boolean;
  filters: YouthFilters;
  selection: Pick<ReturnType<typeof useYouthSelection>, 'selectedProfileId' | 'selectProfile' | 'updateSelectedProfile'>;
  preferences: ReturnType<typeof useTablePreferences<YouthSortKey>>;
  ready?: boolean;
}

/**
 * Displays filtered Youth profiles and saves the changes made from them.
 * @param props.queryKey - Page namespace for Youth queries; the table's rows load under its 'table' key.
 * @example <YouthTable queryKey={YOUTH_QUERY_KEY} {...tableProps} selection={selection} />
 */
export default function YouthTable({
  queryKey, canWrite, filters, preferences, selection, ready = true,
}: YouthTableProps) {
  const { selectedProfileId, updateSelectedProfile } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  // Rows.
  const query = useYouthTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );

  // Cache synchronization.
  const syncSavedYouth = useCallback((savedYouth: YouthProfile) => {
    replaceInfiniteListRow(queryClient, [...queryKey, 'table'], savedYouth);
    updateSelectedProfile(savedYouth);
    void queryClient.invalidateQueries({ queryKey: ['audit', 'youth'] });
  }, [queryClient, queryKey, updateSelectedProfile]);

  // Add and edit workflows.
  const addYouth = useCallback(() => openModal(YouthModal, {
    onSaved: () => { void queryClient.invalidateQueries({ queryKey: [...queryKey, 'table'] }); },
  }), [openModal, queryClient, queryKey]);

  const editYouth = useCallback((youthData: YouthProfile) => openModal(YouthModal, {
    youthData, onSaved: syncSavedYouth,
  }), [openModal, syncSavedYouth]);

  // Row action: adds a note for any youth without selecting them.
  const { openEditor: openProfileNoteEditor } = useProfileNotes(selectedProfileId);
  const addProfileNote = useCallback((youthId: string) => {
    openProfileNoteEditor('new', youthId);
  }, [openProfileNoteEditor]);

  const columns = useYouthTable({ canWrite, actions: { editYouth, addNote: addProfileNote } });

  return <Table
    label="Youth profiles"
    columns={columns}
    actions={canWrite && <Button onClick={addYouth}>+ Add</Button>}
    query={query}
    filtered={hasFilters}
    selectedKey={selectedProfileId}
    onRowSelect={selection.selectProfile}
    state={preferences}
  />;
}
