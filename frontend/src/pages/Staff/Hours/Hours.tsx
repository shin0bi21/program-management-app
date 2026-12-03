import { useMemo, type ReactElement } from 'react';

import ActionsMenu from '../../../common/components/ActionsMenu/ActionsMenu';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import HoursModal from './components/HoursModal/HoursModal';
import HoursCalendar from './components/HoursCalendar/HoursCalendar';
import HoursPayPeriodDashboard from './components/HoursDashboard/HoursPayPeriodDashboard/HoursPayPeriodDashboard';
import HoursCycleDashboard from './components/HoursDashboard/HoursCycleDashboard/HoursCycleDashboard';
import HoursTable from './components/HoursTable/HoursTable';

import { useAuth } from '../../../auth/authContext';
import { getUser } from '../../../auth/storage';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import useHoursTable from './components/HoursTable/hooks/useHoursTable';
import useHoursActions from './hooks/actions/useHoursActions';
import useHoursReferenceData from './hooks/data/useHoursReferenceData';
import useHoursPreferences from './hooks/preferences/useHoursPreferences';
import useHoursSelection from './hooks/selection/useHoursSelection';

import { HOURS_TABLE_KEYS } from './types';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const HOURS_QUERY_KEY = ['hours'] as const;
const HOURS_TABLE_QUERY_KEY = [...HOURS_QUERY_KEY, 'table'] as const;

/**
 * Composes page-owned Hours choices with independent body and dashboard queries.
 * @example <Hours /> // table/calendar rows with staff summaries
 */
export default function Hours(): ReactElement {
  // Permissions.
  const { permissions } = useAuth();
  const currentUserId = getUser()?.id;
  const canWrite = permissions.includes('write:hours');
  const canCompleteTask = permissions.includes('write:tasks');

  // Reference data and preferences.
  const { hoursData, staffData, programData, cycleData } = useHoursReferenceData();
  const staffRows = staffData.data ?? [];
  const writableStaff = useMemo(
    () => (staffData.data ?? []).filter(staffMember => staffMember.writable),
    [staffData.data],
  );
  const preferences = useHoursPreferences({ hoursData, staffData, programData, cycleData });
  const tablePreferences = useTablePreferences({
    key: 'hours-filters',
    tableKeys: HOURS_TABLE_KEYS,
    defaultSorting: { key: 'date', direction: 'desc' },
  });

  // Selection and actions.
  const selection = useHoursSelection({
    staff: staffRows,
    currentUserId,
  });

  const actions = useHoursActions({
    hoursQueryKey: HOURS_QUERY_KEY,
    hoursTableQueryKey: HOURS_TABLE_QUERY_KEY,
    taskQueryKey: TASK_QUERY_KEY,
  });

  const columns = useHoursTable({
    canWrite,
    staff: staffData.data,
    actions,
  });

  // Page messages.
  const hasReferenceDataError = Boolean(hoursData.error || staffData.error || programData.error);

  const pageMessages: PageMessageValue[] = [
    hasReferenceDataError ? 'Could not load Hours reference data.' : null,
    cycleData.error ? {
      message: 'Could not load program cycles.',
      details: 'Cycle filters and cycle-based totals may be unavailable.',
    } : null,
    preferences.error,
    actions.actionError,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <HoursPayPeriodDashboard
        queryKey={HOURS_QUERY_KEY}
        staff={selection.selectedStaff}
      />
      <HoursCycleDashboard
        queryKey={HOURS_QUERY_KEY}
        staff={selection.selectedStaff}
        cycles={cycleData.data ?? []}
      />
    </>
  );

  // Page body.
  const body = (() => {
    if (cycleData.error) return { table: null, calendar: null };

    if (!preferences.dateRange) {
      const emptyCycleView = <p>No cycles available.</p>;
      return { table: emptyCycleView, calendar: emptyCycleView };
    }

    const table = (
      <HoursTable
        queryKey={HOURS_TABLE_QUERY_KEY}
        columns={columns}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        preferences={tablePreferences}
        selection={selection}
      />
    );
    const calendar = (
      <HoursCalendar
        key={JSON.stringify([preferences.appliedFilters, preferences.dateRange])}
        staff={staffRows}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        canWrite={canWrite}
        calendarCacheRef={actions.calendarCacheRef}
        actions={actions}
        selection={selection}
      />
    );
    return { table, calendar };
  })();

  // Actions and dialogs.
  const hoursModal = actions.modal.target && (
    <HoursModal
      key={actions.modal.target.mode === 'edit' ? `entry:${actions.modal.target.item.id}` : 'new'}
      target={actions.modal.target}
      staff={writableStaff}
      programs={programData.data ?? []}
      categories={hoursData.data?.categories ?? []}
      onSave={actions.modal.save}
      onClose={actions.modal.close}
      canCompleteTask={canCompleteTask}
    />
  );

  const confirmationModal = (
    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  );

  const addHoursMenu = canWrite ? (
    <ActionsMenu
      triggerLabel="+ Add"
      ariaLabel="Add hours"
      items={[
        { id: 'session', label: 'Session Hours', onClick: () => actions.add({ type: 'session' }) },
        { id: 'task', label: 'Task Hours', onClick: () => actions.add({ type: 'task' }) },
        { id: 'regular', label: 'Regular Hours', onClick: () => actions.add({ type: 'regular' }) },
      ]}
    />
  ) : undefined;

  return <>
    <PageContainer
      className="hours-page"
      ariaLabel="Hours Page"
      title="Hours"
      loadingSpinner
      messages={pageMessages}
      preferences={preferences}
      search={{ label: 'Search hours', placeholder: 'Search hours' }}
      dashboardContainer={dashboardContainer}
      columns={columns}
      tablePreferences={tablePreferences}
      table={body.table}
      calendar={body.calendar}
      actions={addHoursMenu}
    />
    {hoursModal}
    {confirmationModal}
  </>;
}
