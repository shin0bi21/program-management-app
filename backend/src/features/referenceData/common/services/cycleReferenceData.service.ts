import { sql } from '../../../../common/db/client.ts';
import type { CycleReference } from '../contracts/referenceData.schemas.ts';
import { cycleRowColumns } from '../../../programming/programs/common/services/programCycles.service.ts';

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
