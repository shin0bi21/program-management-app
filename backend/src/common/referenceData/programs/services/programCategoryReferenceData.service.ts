import { sql } from '../../../db/client.ts';
import { programAccessScope } from '../../../policies/program.policies.ts';
import type { SessionUser } from '../../../types/auth.ts';
import type { ProgramCategoryReference } from '../contracts/programCategoryReferenceData.schemas.ts';

/**
 * Returns every program category in display order.
 * @example await getProgramCategories() // all 9 categories ordered by display_order
 */
export function getProgramCategories() {
  return sql<ProgramCategoryReference[]>`
    SELECT id, name
    FROM program_categories
    ORDER BY display_order, name
  `;
}

/**
 * Returns the categories enabled for one program in display order; a program the user can't access has none.
 * @param user - Signed-in user whose program assignments apply.
 * @param programId - Program whose enabled categories are returned.
 * @example await getEnabledProgramCategories(unassignedStaff, programId) // []
 */
export function getEnabledProgramCategories(user: SessionUser, programId: string) {
  return sql<ProgramCategoryReference[]>`
    SELECT category.id, category.name
    FROM program_has_categories enabled
    INNER JOIN program_categories category ON category.id = enabled.category_id
    WHERE enabled.program_id = ${programId}
      AND ${programAccessScope(user, sql`enabled.program_id`)}
    ORDER BY category.display_order, category.name
  `;
}
