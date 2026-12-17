import { sql } from '../../../common/db/client.ts';
import type { CycleReference } from '../../../contracts/referenceData/referenceData.schemas.ts';
import { cycleRowColumns } from '../../programming/programs/services/cycles/cycleRowQuery.ts';

/**
 * Lists cycle choices, newest first.
 * @example getCycleReferenceData() // cycle rows
 */
export function getCycleReferenceData() {
  return sql<CycleReference[]>`
    SELECT ${cycleRowColumns}
    FROM program_cycles cycle
    ORDER BY cycle.starts_on DESC, cycle.title, cycle.id
  `;
}
