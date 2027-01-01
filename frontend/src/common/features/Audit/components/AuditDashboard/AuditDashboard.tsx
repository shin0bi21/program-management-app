import Dashboard from '../../../../components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../components/Modal/Modal';
import useOpenModal from '../../../../components/Modal/hooks/useOpenModal';
import { formatShortDate } from '../../../../utils/date';
import AuditHistory from '../AuditHistory/AuditHistory';
import useAuditData from './hooks/useAuditData';

interface AuditDashboardProps {
  resource: string;
  record: { id: string; createdAt: string } | null;
  recordLabel: string;
}

/**
 * Summarizes the selected record's audit history (created date, change count, last changed date)
 * and opens the full list of what changed.
 * @param props.resource - The record's API path, whose feature lists its history under `/:id/audit`.
 * @param props.record - Selected record, or null when no row is selected. Its own creation date is shown,
 * because the oldest saves can be missing from the history.
 * @param props.recordLabel - What the record is called, such as "youth" in "Select a youth to view history."
 * @example <AuditDashboard resource="youth" record={youth} recordLabel="youth" />
 */
export default function AuditDashboard({ resource, record, recordLabel }: AuditDashboardProps) {
  const openModal = useOpenModal(record?.id);
  const { data: edits, isLoading, error, refetch } = useAuditData(resource, record?.id ?? null);
  const lastChange = edits?.[0];

  let emptyMessage: string | undefined;
  if (!record) emptyMessage = `Select a ${recordLabel} to view history.`;
  else if (!lastChange) emptyMessage = 'No history recorded.';

  return <Dashboard
    title="Audit History"
    loading={isLoading}
    loadingLabel="Loading history…"
    error={{ message: 'History unavailable', cause: error, retry: () => { void refetch(); } }}
    emptyMessage={emptyMessage}
    details={[
      { label: 'Created', value: record && formatShortDate(record.createdAt) },
      { label: 'Changes', value: edits?.length },
      { label: 'Last Changed', value: lastChange && formatShortDate(lastChange.createdAt) },
    ]}
    actions={[{
      label: 'View',
      ariaLabel: 'View history',
      disabled: !lastChange,
      onClick: () => { if (record) openModal(AuditModal, { resource, recordId: record.id }); },
    }]}
  />;
}

interface AuditModalProps {
  resource: string;
  recordId: string;
}

/** Opens the record's audit history. */
function AuditModal(data: AuditModalProps) {
  return <Modal data={data} title="Audit History" maxWidth="760px" content={AuditModalContent} />;
}

/** Lists the record's current history, so it updates after a save. */
function AuditModalContent({ data: { resource, recordId } }: ModalContentProps<AuditModalProps, never>) {
  const { data: edits = [] } = useAuditData(resource, recordId);

  return <AuditHistory edits={edits} />;
}
