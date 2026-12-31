import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import type { DateRange } from '../../../../../common/utils/dateRange';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type { ItemMoveContext, RenderRowContext } from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import HoursModal, { type HoursModalProps } from '../HoursModal/HoursModal';
import buildHoursItem from './HoursItem/HoursItem';
import useHoursCalendarData from './hooks/useHoursCalendarData';
import { deleteHours, setHours } from '../../api/hours.api';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';
import './HoursCalendar.css';

interface HoursCalendarProps {
  queryKey: readonly unknown[];
  ready?: boolean;
  staff: StaffReference[];
  cycles: readonly CycleReference[];
  filters: HoursFilters;
  dateRange?: DateRange;
  canWrite: boolean;
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedStaff' | 'selectStaff'>;
}

/**
 * Displays logged hours by staff member and day, and saves the changes made on the calendar.
 * @param props.queryKey - Page namespace for Hours queries.
 * @example <HoursCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function HoursCalendar({
  queryKey,
  ready = true,
  staff,
  cycles,
  filters,
  dateRange,
  canWrite,
  selection,
}: HoursCalendarProps) {
  const { staffIds } = filters;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [actionError, setActionError] = useState<string | null>(null);
  const { position, setPosition } = useCalendarPreference('hours-preferences');
  const calendar = useHoursCalendarData(filters, dateRange, cycles, ready);
  const { upsertRecord, removeRecord } = calendar;

  const visibleStaff = useMemo(() => {
    if (!dateRange) return [];
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [dateRange, staffIds, staff]);

  // Cache synchronization.
  const refreshOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...queryKey, 'dashboard'] });
  }, [queryClient, queryKey]);

  const syncHours = useCallback((entry: Hours) => {
    upsertRecord(entry);
    refreshOverview();
  }, [refreshOverview, upsertRecord]);

  // Add and edit workflows.
  const openAddHoursModal = useCallback((context?: HoursModalProps['context']) => {
    openModal(HoursModal, { context, onSaved: syncHours });
  }, [openModal, syncHours]);

  const openEditHoursModal = useCallback((entry: Hours) => {
    openModal(HoursModal, { entry, onSaved: syncHours });
  }, [openModal, syncHours]);

  // Placement workflow (drag-and-drop move).
  const moveHours = useCallback(async (entry: Hours, date: Hours['date']) => {
    setActionError(null);

    try {
      syncHours(await setHours({
        staffId: entry.staffId,
        programId: entry.programId,
        category: entry.category,
        date,
        hours: entry.hours,
        note: entry.note,
      }, entry.id));
    } catch {
      setActionError('Unable to move logged hours.');
    }
  }, [syncHours]);

  // Delete workflow (confirmation and removal).
  const requestDelete = useCallback((entry: Hours) => openModal(ConfirmModal, {
    title: 'Delete logged hours',
    message: `Delete these ${entry.categoryLabel.toLowerCase()} hours?`,
    action: 'delete',
    onConfirm: async () => {
      await deleteHours(entry.id);

      removeRecord(entry);
      refreshOverview();
    },
  }), [openModal, refreshOverview, removeRecord]);

  const getItem = useCallback((entry: Hours) => {
    const canModifyEntry = canWrite && entry.writable;

    return {
      ...buildHoursItem(entry, {
        onEdit: canModifyEntry ? () => openEditHoursModal(entry) : undefined,
        onDelete: canModifyEntry ? () => requestDelete(entry) : undefined,
      }),
      draggable: canModifyEntry,
    };
  }, [canWrite, openEditHoursModal, requestDelete]);

  return <>
    <MessageOverlay messages={[actionError]} />
    <TimelineCalendar
      ariaLabel="Staff hours calendar"
      actions={canWrite && <Button onClick={() => openAddHoursModal()}>+ Add</Button>}
      dateRange={dateRange}
      position={position}
      onPositionChange={setPosition}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
      error={calendar.error}
      errorTitle="Hours calendar unavailable"
      onRetry={calendar.retry}

      rows={visibleStaff}
      rowHeader="Name"
      renderRow={renderStaffRow}
      selectedRowId={selection.selectedStaff?.id}
      onRowSelect={row => selection.selectStaff(row.id)}

      records={calendar.records}
      getItem={getItem}

      onItemMove={({ record, nextRange }) => moveHours(record, nextRange.start)}
      canItemMove={canMoveWithinStaff}

      onCellActivate={canWrite
        ? ({ row, period }) => openAddHoursModal({ staffId: row.id, date: period.key })
        : undefined}
      canActivateRowCells={isWritableStaff}
    />
  </>;
}

/**
 * Displays the staff member for a calendar row.
 * @example renderStaffRow(context) // compact staff name
 */
function renderStaffRow({ row }: RenderRowContext<StaffReference>) {
  return (
    <span className="hours-calendar-staff-name" aria-label={`${row.firstName} ${row.lastName}`}>
      {formatCompactPersonName(row.firstName, row.lastName)}
    </span>
  );
}

/**
 * Allows a move only within the same staff row.
 * @example canMoveWithinStaff(context) // false when destination staff differs
 */
function canMoveWithinStaff({ row, destinationRow }: ItemMoveContext<StaffReference, Hours>) {
  return row.id === destinationRow.id;
}

/** Reports whether hours can be logged in a staff row. @example isWritableStaff(staffMember) // staffMember.writable */
function isWritableStaff(staffMember: StaffReference) {
  return staffMember.writable;
}
