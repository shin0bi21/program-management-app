import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import type { AuditEdit } from '../../../../../../../backend/src/common/contracts/audit.schemas';
import { formatShortDate, isDateKey } from '../../../../utils/date';
import '../../../../components/Table/Table.css';
import './AuditHistory.css';

interface AuditHistoryProps {
  edits: readonly AuditEdit[];
}

/**
 * Shows a card for each save: who made it and when, then what changed in each table.
 * Each card opens and closes; the newest starts open. A new record has no old values, so its card leaves them out.
 * @param props.edits - Saves in display order, newest first.
 * @example <AuditHistory edits={edits} />
 */
export default function AuditHistory({ edits }: AuditHistoryProps) {
  if (!edits.length) return <p className="empty-state">No history recorded.</p>;

  return <ol className="audit-history" aria-label="Audit history">
    {edits.map(({ id, action, createdAt, createdBy, changes }, index) => <li key={id}>
      <details open={index === 0}>
        <summary>
          <FontAwesomeIcon icon={faChevronRight} className="chevron" aria-hidden="true" />
          <h3>{action === 'create' ? 'Create' : 'Edit'}</h3>
          <span>{createdBy} · {formatShortDate(createdAt)}</span>
          <span className="count">{changes.length} {changes.length === 1 ? 'change' : 'changes'}</span>
        </summary>
        {[...new Set(changes.map(change => change.table))].map(table => <div key={table} className="changes">
          <table className="table">
            <caption>Table: {table}</caption>
            <thead><tr>
              <th scope="col">Field</th>
              {action === 'edit' && <th scope="col">Old</th>}
              <th scope="col">New</th>
            </tr></thead>
            <tbody>
              {changes.filter(change => change.table === table).map((change, row) => <tr key={row}>
                <td>{change.field}</td>
                {action === 'edit' && <td className="old">{formatValue(change.old)}</td>}
                <td className="new">{formatValue(change.new)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>)}
      </details>
    </li>)}
  </ol>;
}

/** Shows dates as the rest of the app does, and a dash for no value. @example formatValue('2012-06-15') // 'Jun 15, 2012' */
function formatValue(value: string | null) {
  if (!value) return '—';
  return isDateKey(value) ? formatShortDate(value) : value;
}
