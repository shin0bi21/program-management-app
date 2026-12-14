import { addMatches, type Findings } from '../utils.ts';

const DATA_SERVICE = 'backend/src/common/services/dataService.ts';
const AUDIT_COLUMNS_MESSAGE = 'Leave audit columns to the audit triggers; run the write through transaction() from common/services/dataService.';
const TRANSACTION_MESSAGE = 'Open transactions with transaction() from common/services/dataService so the write is tagged for the audit.';

/**
 * Appends findings for backend SQL that writes audit columns by hand or opens a transaction outside the data service.
 * @example checkAuditColumns([], 'backend/src/features/a/aService.ts', 'SET updated_at = NOW()') // one finding
 */
export function checkAuditColumns(violations: Findings, file: string, source: string): void {
  // 1. Restrict analysis to feature and common modules other than the data service and tests.
  if (
    !/^backend\/src\/(?:common|features)\/.*\.ts$/.test(file)
    || file === DATA_SERVICE
    || file.startsWith('backend/src/common/test/')
    || /\.(?:test|spec)\.ts$/.test(file)
  ) return;

  // 2. Report SET assignments and INSERT column lists that name audit columns.
  addMatches(violations, file, source, /\bSET\b[^;`]*\b(?:created_at|created_by|updated_at|updated_by)\s*=/gs, AUDIT_COLUMNS_MESSAGE);
  addMatches(violations, file, source, /INSERT INTO\s+\w+(?:\s+AS\s+\w+)?\s*\([^)]*\b(?:created_at|created_by|updated_at|updated_by)\b/g, AUDIT_COLUMNS_MESSAGE);

  // 3. Report transactions opened directly on the client.
  addMatches(violations, file, source, /\bsql\.begin\s*\(/g, TRANSACTION_MESSAGE);
}
