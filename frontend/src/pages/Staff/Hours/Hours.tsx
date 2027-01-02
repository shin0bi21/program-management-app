import { hasAccess } from '../../../../../backend/src/common/contracts/access.schemas';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay, { type MessageValue } from '../../../common/components/MessageOverlay/MessageOverlay';
import AuditDashboard from '../../../common/features/Audit/components/AuditDashboard/AuditDashboard';
import HoursCalendar from './components/HoursCalendar/HoursCalendar';
import HoursPayPeriodDashboard from './components/HoursDashboard/HoursPayPeriodDashboard/HoursPayPeriodDashboard';
import HoursCycleDashboard from './components/HoursDashboard/HoursCycleDashboard/HoursCycleDashboard';
import HoursTable from './components/HoursTable/HoursTable';

import { useAuth } from '../../../auth/session';
import useHoursReferenceData from './hooks/data/useHoursReferenceData';
import useHoursPreferences from './hooks/preferences/useHoursPreferences';
import useHoursSelection from './hooks/selection/useHoursSelection';

const HOURS_QUERY_KEY = ['hours'] as const;

/**
 * Composes page-owned Hours choices with independent body and dashboard queries.
 * @example <Hours /> // table/calendar rows with staff summaries
 */
export default function Hours() {
  const { user, role } = useAuth();
  const currentUserId = user?.id;

  // Reference data and preferences.
  const { hoursData, staffData, programData, cycleData } = useHoursReferenceData();
  const staffRows = staffData.data ?? [];
  const preferences = useHoursPreferences({ hoursData, staffData, programData, cycleData });

  // Selection.
  const selection = useHoursSelection({
    staff: staffRows,
    currentUserId,
  });

  // Page messages.
  const hasReferenceDataError = Boolean(hoursData.error || staffData.error || programData.error);

  const pageMessages: MessageValue[] = [
    hasReferenceDataError ? 'Could not load Hours reference data.' : null,
    // The calendar needs cycles, so finding none is reported like a failed load.
    cycleData.error || cycleData.data?.length === 0 ? {
      message: 'Could not load program cycles.',
      details: 'Cycle filters and cycle-based totals may be unavailable.',
    } : null,
    preferences.error,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <HoursPayPeriodDashboard
        queryKey={HOURS_QUERY_KEY}
        staff={selection.selectedStaff}
        cycles={cycleData.data ?? []}
        ready={!staffData.isLoading}
      />
      <HoursCycleDashboard
        queryKey={HOURS_QUERY_KEY}
        staff={selection.selectedStaff}
        cycles={cycleData.data ?? []}
        ready={!staffData.isLoading && !cycleData.isLoading}
      />
      {hasAccess(role, 'admin') && <AuditDashboard
        resource="hours"
        record={selection.selectedRecord}
        recordLabel="logged entry"
      />}
    </>
  );

  // Page body.
  const table = (
    <HoursTable
      queryKey={HOURS_QUERY_KEY}
      filters={preferences.appliedFilters}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );
  const calendar = (
    <HoursCalendar
      queryKey={HOURS_QUERY_KEY}
      ready={preferences.ready}
      staff={staffRows}
      cycles={cycleData.data ?? []}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      selection={selection}
    />
  );

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      ariaLabel="Hours Page"
      title="Hours"
      preferences={preferences}
      search={{ label: 'Search hours', placeholder: 'Search hours' }}
      dashboardContainer={dashboardContainer}
      table={table}
      calendar={calendar}
    />
  </>;
}
