import Dashboard from '../../components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../components/Modal/Modal';
import useOpenModal from '../../components/Modal/hooks/useOpenModal';
import { formatShortDate, isDateKey } from '../../utils/date';
import useAuditData from './hooks/useAuditData';
import '../../components/Table/Table.css';
import './AuditDashboard.css';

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
  return <Modal data={data} title="Audit History" maxWidth="960px" content={AuditEditList} />;
}

/** Lists each save, newest first, with a row for every field it changed. */
function AuditEditList({ data: { resource, recordId } }: ModalContentProps<AuditModalProps, never>) {
  const { data: edits = [] } = useAuditData(resource, recordId);

  return <div className="audit-edits">
    <table className="table" aria-label="Audit history">
      <thead><tr>
        {['Action', 'Date', 'Staff', 'Table', 'Field(s)', 'Old', 'New'].map(label => <th key={label} scope="col">{label}</th>)}
      </tr></thead>
      {edits.map(edit => <tbody key={edit.id}>
        {edit.changes.map((change, index) => <tr key={index}>
          {index === 0 && <>
            <td rowSpan={edit.changes.length}>{edit.action === 'create' ? 'Create' : 'Edit'}</td>
            <td rowSpan={edit.changes.length}>{formatShortDate(edit.createdAt)}</td>
            <td rowSpan={edit.changes.length}>{edit.createdBy}</td>
          </>}
          <td>{change.table}</td>
          <td>{change.field}</td>
          <td>{formatValue(change.old)}</td>
          <td>{formatValue(change.new)}</td>
        </tr>)}
      </tbody>)}
    </table>
  </div>;
}

/** Shows dates as the rest of the app does, and a dash for no value. @example formatValue('2012-06-15') // 'Jun 15, 2012' */
function formatValue(value: string | null) {
  if (!value) return '—';
  return isDateKey(value) ? formatShortDate(value) : value;
}
