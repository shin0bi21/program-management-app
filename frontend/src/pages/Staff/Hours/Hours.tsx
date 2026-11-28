import { useCallback, useMemo, useRef, type ReactElement } from 'react';

import ActionsMenu from '../../../common/components/ActionsMenu/ActionsMenu';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import HoursModal from './components/HoursModal/HoursModal';
import HoursCalendar from './components/HoursCalendar/HoursCalendar';
import HoursPayPeriodSummary from './components/HoursDashboard/HoursPayPeriodSummary/HoursPayPeriodSummary';
import HoursCycleSummary from './components/HoursDashboard/HoursCycleSummary/HoursCycleSummary';
import HoursTable from './components/HoursTable/HoursTable';

import { useAuth } from '../../../auth/authContext';
import { getUser } from '../../../auth/storage';
import useHoursTable from './components/HoursTable/hooks/useHoursTable';
import useHoursActions from './hooks/actions/useHoursActions';
import useHoursReferenceData from './hooks/data/useHoursReferenceData';
import useHoursPreferences from './hooks/preferences/useHoursPreferences';
import useHoursSelection from './hooks/selection/useHoursSelection';

import { getOpenTasks } from '../Tasks/api/tasks.api';
import { HOURS_TABLE_KEYS, type Hours, type HoursCalendarIndex } from './types';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const HOURS_QUERY_KEY = ['hours'] as const;
const HOURS_TABLE_QUERY_KEY = [...HOURS_QUERY_KEY, 'table'] as const;

/**
 * Composes page-owned Hours choices with independent body and dashboard queries.
 * @example <Hours /> // table/calendar rows with staff summaries
 */
export default function HoursPage(): ReactElement {
  // Permissions.
  const { permissions } = useAuth();
  const currentUserId = getUser()?.id;
  const canWrite = permissions.includes('write:hours');
  const canCompleteTask = permissions.includes('write:tasks');

  // Reference data and preferences.
  const referenceData = useHoursReferenceData();
  const { staff, programs, cycles, hoursOptions } = referenceData;
  const staffRows = staff.data ?? [];
  const writableStaff = useMemo(
    () => (staff.data ?? []).filter(staffMember => staffMember.writable),
    [staff.data],
  );
  const preferences = useHoursPreferences(referenceData, HOURS_TABLE_KEYS);

  const calendarIndexRef = useRef<HoursCalendarIndex | null>(null);

  const syncHoursView = useCallback((item: Hours) => {
    calendarIndexRef.current?.upsert(item);
  }, []);

  const removeHoursFromViews = useCallback((itemId: Hours['id']) => {
    calendarIndexRef.current?.remove(itemId);
  }, []);

  // Selection and actions.
  const selection = useHoursSelection({
    staff: staffRows,
    currentUserId,
  });

  const actions = useHoursActions({
    hoursQueryKey: HOURS_QUERY_KEY,
    hoursTableQueryKey: HOURS_TABLE_QUERY_KEY,
    taskQueryKey: TASK_QUERY_KEY,
    onItemChanged: syncHoursView,
    onItemRemoved: removeHoursFromViews,
  });

  const table = useHoursTable({
    canWrite,
    staff: staff.data,
    actions,
  });

  // View configuration.
  const hoursTable = (
    <HoursTable
      queryKey={HOURS_TABLE_QUERY_KEY}
      columns={table.columns}
      hiddenColumnKeys={preferences.table.hiddenColumns}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      sorting={preferences.table.sorting}
      columnWidths={preferences.table.columnWidths}
      selectedRowId={selection.selectedRowId}
      onRowSelect={selection.selectRow}
      onSortingChange={preferences.table.setSorting}
      onColumnWidthsChange={preferences.table.setColumnWidths}
    />
  );

  const hoursCalendar = (
    <HoursCalendar
      key={JSON.stringify([preferences.appliedFilters, preferences.dateRange])}
      staff={staffRows}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      canWrite={canWrite}
      selectedStaffId={selection.selectedStaff?.id}
      calendarIndexRef={calendarIndexRef}
      actions={actions}
      onStaffSelect={selection.selectStaff}
    />
  );

  const viewUnavailable = cycles.error ? <p>Cycles unavailable.</p> : <p>No cycles available.</p>;
  const hasCycleBounds = Boolean(preferences.dateRange) && !cycles.error;
  const optionsError = hoursOptions.error || staff.error || programs.error;

  // Render.
  return <>
    <PageContainer
      className="hours-page"
      ariaLabel="Hours overview and records"
      controls={preferences}
      loadingSpinner
      title="Hours"
      actions={canWrite ? <ActionsMenu
        triggerLabel="+ Add"
        ariaLabel="Add hours"
        items={[
          { id: 'session', label: 'Session Hours', onClick: () => actions.add({ type: 'session' }) },
          { id: 'task', label: 'Task Hours', onClick: () => actions.add({ type: 'task' }) },
          { id: 'regular', label: 'Regular Hours', onClick: () => actions.add({ type: 'regular' }) },
        ]}
      /> : undefined}

      search={{ label: 'Search hours', placeholder: 'Search hours' }}
      columns={table.columns}
      messages={[
        optionsError ? {
          message: 'Could not load hour options.',
          details: 'Staff, programs, hour categories, and hour types could not be loaded.',
        } : null,
        cycles.error ? {
          message: 'Could not load program cycles.',
          details: 'Cycle filters and cycle-based totals may be unavailable.',
        } : null,
        preferences.error,
        actions.moveError,
      ]}
      dashboard={<>
        <HoursPayPeriodSummary
          queryKey={HOURS_QUERY_KEY}
          staff={selection.selectedStaff}
        />
        <HoursCycleSummary
          queryKey={HOURS_QUERY_KEY}
          staff={selection.selectedStaff}
          cycles={cycles.data ?? []}
        />
      </>}
      table={hasCycleBounds ? hoursTable : viewUnavailable}
      calendar={hasCycleBounds ? hoursCalendar : viewUnavailable}
    />

    <HoursModal
      target={actions.modal.target}
      staff={writableStaff}
      programs={programs.data ?? []}
      categories={hoursOptions.data?.categories ?? []}
      loadTasks={getOpenTasks}
      onClose={actions.modal.close}
      onSave={actions.modal.save}
      canCompleteTask={canCompleteTask}
    />

    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  </>;
}
