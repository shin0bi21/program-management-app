import { sql } from '../../../db/client.ts';
import type { CycleReference } from '../contracts/cycleReferenceData.schemas.ts';
import { cycleRowColumns } from '../../../../features/programming/programs/common/services/programCycles.service.ts';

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
