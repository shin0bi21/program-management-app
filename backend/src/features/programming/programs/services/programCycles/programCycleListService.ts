import { sql } from '../../../../../common/db/client';
import type { AccessTokenPayload } from '../../../../../common/types/auth';
import type { ProgramCycleQuery } from '../../programCycle.schemas';
import { getProgramCycleRows, type ProgramCycleRow } from './programCycleRowQuery';
import { buildProgramCycleFilters } from './programCycleRowQuery';

/**
 * Lists matching program-cycle summaries.
 * @param user - User whose program access limits scoped results.
 * @param filterValues - Validated program, cycle, and discovery selections.
 * @example listProgramCycles(user, filterValues) // newest cycles first
 */
export function listProgramCycles(user: AccessTokenPayload, filterValues: ProgramCycleQuery) {
  // 1. Load matching program-cycle rows.
  return sql<ProgramCycleRow[]>`
    ${getProgramCycleRows(buildProgramCycleFilters(user, filterValues))}
    ORDER BY cycle.starts_on DESC, pc.program_id DESC, pc.cycle_id DESC
  `;
}
