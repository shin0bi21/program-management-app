import type { AuditEdit } from '../../../../../../../backend/src/common/contracts/audit.schemas';
import { formatShortDate, isDateKey } from '../../../../utils/date';
import '../../../../components/Table/Table.css';
import './AuditHistory.css';

interface AuditHistoryProps {
  edits: readonly AuditEdit[];
}

/**
 * Shows each save with who made it, and a row for every field it changed.
 * @param props.edits - Saves in display order, newest first.
 * @example <AuditHistory edits={edits} />
 */
export default function AuditHistory({ edits }: AuditHistoryProps) {
  if (!edits.length) return <p className="empty-state">No history recorded.</p>;

  return <div className="audit-history">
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
