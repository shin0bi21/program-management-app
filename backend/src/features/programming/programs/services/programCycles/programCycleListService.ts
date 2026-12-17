import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { ProgramCycleAssignment, ProgramCycleQuery } from '../../../../../contracts/programming/programs/programCycle.schemas.ts';
import { getProgramCycleRows } from './programCycleRowQuery.ts';
import { buildProgramCycleFilters } from './programCycleRowQuery.ts';

/**
 * Lists matching program-cycle summaries.
 * @param user - User whose program access limits scoped results.
 * @param filterValues - Validated program, cycle, and discovery selections.
 * @example listProgramCycles(user, filterValues) // newest cycles first
 */
export function listProgramCycles(user: AccessTokenPayload, filterValues: ProgramCycleQuery) {
  // 1. Load matching program-cycle rows.
  return sql<ProgramCycleAssignment[]>`
    ${getProgramCycleRows(buildProgramCycleFilters(user, filterValues))}
    ORDER BY cycle.starts_on DESC, pc.program_id DESC, pc.cycle_id DESC
  `;
}
