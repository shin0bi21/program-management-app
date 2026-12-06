import { addMatches, type Findings } from '../utils.ts';

const AUDIT_HELPER = 'backend/src/services/shared/auditRow.ts';
const MESSAGE = 'Write audit columns with createRowAudit/updateRowAudit from services/shared/auditRow.';

/**
 * Appends findings for service SQL that assigns or inserts audit columns by hand.
 * @example checkAuditColumns([], 'backend/src/services/a.ts', 'SET updated_at = NOW()') // one finding
 */
export function checkAuditColumns(violations: Findings, file: string, source: string): void {
  // 1. Restrict analysis to service modules other than the helper and tests.
  if (!/^backend\/src\/services\/.*\.ts$/.test(file) || file === AUDIT_HELPER || /\.(?:test|spec)\.ts$/.test(file)) return;

  // 2. Report SET assignments and INSERT column lists that name audit columns.
  addMatches(violations, file, source, /\b(?:updated_at|updated_by)\s*=/g, MESSAGE);
  addMatches(violations, file, source, /INSERT INTO\s+\w+(?:\s+AS\s+\w+)?\s*\([^)]*\b(?:created_by|updated_by)\b/g, MESSAGE);
}
