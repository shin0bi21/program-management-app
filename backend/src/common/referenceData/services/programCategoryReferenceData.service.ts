import { sql } from '../../db/client.ts';
import type { ProgramCategoryReference } from '../contracts/referenceData.schemas.ts';

/**
 * Returns program categories in display order, optionally scoped to one program's enabled set.
 * @param programId - When supplied, restricts results to `program_has_categories` for that program.
 * @example await getProgramCategories() // all 9 categories ordered by display_order
 */
export async function getProgramCategories(programId?: string): Promise<ProgramCategoryReference[]> {
  if (programId) {
    return sql<ProgramCategoryReference[]>`
      SELECT category.id, category.name
      FROM program_has_categories enabled
      INNER JOIN program_categories category ON category.id = enabled.category_id
      WHERE enabled.program_id = ${programId}
      ORDER BY category.display_order, category.name
    `;
  }

  return sql<ProgramCategoryReference[]>`
    SELECT id, name
    FROM program_categories
    ORDER BY display_order, name
  `;
}
