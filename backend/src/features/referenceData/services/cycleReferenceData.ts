import { sql } from '../../../common/db/client.ts';
import { cycleRowColumns, type CycleRow } from '../../programming/programs/services/cycles/cycleRowQuery.ts';

/**
 * Lists cycle choices, newest first.
 * @example getCycleReferenceData() // cycle rows
 */
export function getCycleReferenceData() {
  return sql<CycleRow[]>`
    SELECT ${cycleRowColumns}
    FROM program_cycles cycle
    ORDER BY cycle.starts_on DESC, cycle.title, cycle.id
  `;
}
