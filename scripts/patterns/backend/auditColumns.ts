import { addMatches, type Findings } from '../utils.ts';

const AUDIT_HELPER = 'backend/src/common/services/auditRow.ts';
const MESSAGE = 'Write audit columns with createRowAudit/updateRowAudit from common/services/auditRow.';

/**
 * Appends findings for backend SQL that assigns or inserts audit columns by hand.
 * @example checkAuditColumns([], 'backend/src/features/a/aService.ts', 'SET updated_at = NOW()') // one finding
 */
export function checkAuditColumns(violations: Findings, file: string, source: string): void {
  // 1. Restrict analysis to feature and common modules other than the helper and tests.
  if (
    !/^backend\/src\/(?:common|features)\/.*\.ts$/.test(file)
    || file === AUDIT_HELPER
    || file.startsWith('backend/src/common/test/')
    || /\.(?:test|spec)\.ts$/.test(file)
  ) return;

  // 2. Report SET assignments and INSERT column lists that name audit columns.
  addMatches(violations, file, source, /\b(?:updated_at|updated_by)\s*=/g, MESSAGE);
  addMatches(violations, file, source, /INSERT INTO\s+\w+(?:\s+AS\s+\w+)?\s*\([^)]*\b(?:created_by|updated_by)\b/g, MESSAGE);
}
