import { sql } from '../../db/client.ts';
import type { ProgramCategory } from '../contracts/referenceData.schemas.ts';

/** Canonical category option row served from `program_categories`. */
export interface ProgramCategoryOption {
  id: ProgramCategory;
  name: string;
}

/**
 * Returns program categories in display order, optionally scoped to one program's enabled set.
 * @param programId - When supplied, restricts results to `program_has_categories` for that program.
 * @example await getProgramCategories() // all 9 categories ordered by display_order
 */
export async function getProgramCategories(programId?: string): Promise<ProgramCategoryOption[]> {
  if (programId) {
    return sql<ProgramCategoryOption[]>`
      SELECT category.id, category.name
      FROM program_has_categories enabled
      INNER JOIN program_categories category ON category.id = enabled.category_id
      WHERE enabled.program_id = ${programId}
      ORDER BY category.display_order, category.name
    `;
  }

  return sql<ProgramCategoryOption[]>`
    SELECT id, name
    FROM program_categories
    ORDER BY display_order, name
  `;
}

/**
 * Seeds default `program_has_categories` rows for a newly created program.
 * Youth programs receive `session` and `planning_prep`; internal programs receive all categories.
 * @param trx - Active transaction creating the program row.
 * @param programId - ID of the newly created program.
 * @param type - Program type (`'youth'` or `'internal'`).
 * @example await seedDefaultProgramCategories(trx, programId, 'youth')
 */
export async function seedDefaultProgramCategories(
  trx: typeof sql,
  programId: string,
  type: 'youth' | 'internal',
): Promise<void> {
  if (type === 'internal') {
    await trx`
      INSERT INTO program_has_categories (program_id, category_id)
      SELECT ${programId}, id
      FROM program_categories
      ON CONFLICT (program_id, category_id) DO NOTHING
    `;
    return;
  }

  await trx`
    INSERT INTO program_has_categories (program_id, category_id)
    SELECT ${programId}, id
    FROM program_categories
    WHERE id IN ('session', 'planning_prep')
    ON CONFLICT (program_id, category_id) DO NOTHING
  `;
}
