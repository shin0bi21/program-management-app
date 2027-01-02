import { hasAccess } from '../../../../../backend/src/common/contracts/access.schemas';
import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import useRecordSelection from '../../../common/components/PageContainer/hooks/useRecordSelection';
import MessageOverlay, { type MessageValue } from '../../../common/components/MessageOverlay/MessageOverlay';
import AuditDashboard from '../../../common/features/Audit/components/AuditDashboard/AuditDashboard';
import YouthNotesDashboard from './components/YouthDashboard/YouthNotesDashboard/YouthNotesDashboard';
import YouthTable from './components/YouthTable/YouthTable';
import useYouthPreferences from './hooks/preferences/useYouthPreferences';
import useYouthReferenceData from './hooks/data/useYouthReferenceData';
import { getErrorMessage } from '../../../http/errors';
import type { YouthProfile } from '../../../../../backend/src/features/youth/common/contracts/youth.schemas';

const YOUTH_QUERY_KEY = ['youth'] as const;

/**
 * Coordinates the selected profile and collection preferences.
 * @example <Profiles /> // selected profiles remain available when table filters change
 */
export default function Profiles() {
  const { role } = useAuth();

  // Reference data and preferences.
  const { programData, cycleData, schoolData } = useYouthReferenceData();
  const preferences = useYouthPreferences({ programData, cycleData, schoolData });

  // Selection.
  const selection = useRecordSelection<YouthProfile>();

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
      <YouthNotesDashboard youth={selection.selectedRecord} />
      {hasAccess(role, 'admin') && <AuditDashboard
        resource="youth"
        record={selection.selectedRecord}
        recordLabel="youth"
      />}
    </>
  );

  // Page body.
  const body = (
    <YouthTable
      queryKey={YOUTH_QUERY_KEY}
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
