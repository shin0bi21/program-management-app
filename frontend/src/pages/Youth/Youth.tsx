import { useAuth } from '../../auth/session';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import MessageOverlay, { type MessageValue } from '../../common/components/MessageOverlay/MessageOverlay';
import AuditDashboard from '../../common/features/Audit/components/AuditDashboard/AuditDashboard';
import YouthNotesDashboard from './components/YouthDashboard/YouthNotesDashboard/YouthNotesDashboard';
import YouthTable from './components/YouthTable/YouthTable';
import { useYouthSelection } from './hooks/selection/useYouthSelection';
import useYouthPreferences from './hooks/preferences/useYouthPreferences';
import useYouthReferenceData from './hooks/data/useYouthReferenceData';
import { getErrorMessage } from '../../http/errors';

const YOUTH_QUERY_KEY = ['youth'] as const;

/**
 * Coordinates saved Youth selection and collection preferences.
 * @example <Youth /> // selected profiles remain available when table filters change
 */
export default function Youth() {
  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:youth_profiles');
  const canReadAudit = permissions.includes('read:audit');

  // Reference data and preferences.
  const { programData, cycleData, schoolData } = useYouthReferenceData();
  const preferences = useYouthPreferences({ programData, cycleData, schoolData });

  // Selection.
  const selection = useYouthSelection();

  // Page messages.
  const pageMessages: MessageValue[] = [
    preferences.error,
    programData.error ? getErrorMessage(programData.error, 'Could not load programs') : null,
    cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : null,
    schoolData.error ? getErrorMessage(schoolData.error, 'Could not load schools') : null,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <YouthNotesDashboard
        youth={selection.selectedProfile}
        canWrite={canWrite}
      />
      {canReadAudit && <AuditDashboard
        resource="youth"
        record={selection.selectedProfile}
        recordLabel="youth"
      />}
    </>
  );

  // Page body.
  const body = (
    <YouthTable
      queryKey={YOUTH_QUERY_KEY}
      canWrite={canWrite}
      filters={preferences.appliedFilters}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Profiles"
      ariaLabel="Youth profiles"
      preferences={preferences}
      search={{ label: 'Search youth', placeholder: 'Search youth, school, or program' }}
      dashboardContainer={dashboardContainer}
      table={body}
    />
  </>;
}
