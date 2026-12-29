import { sql } from '../../../db/client.ts';
import type { YouthReference } from '../contracts/youthReferenceData.schemas.ts';
import { getYouthRows } from '../../../../features/youth/common/services/youth.service.ts';

/**
 * Lists every youth profile as a selector choice, ordered by name.
 * @example getYouthReferenceData() // [{ id, firstName: 'Avery', lastName: 'Lee' }, ...]
 */
export function getYouthReferenceData() {
  return sql<YouthReference[]>`
    SELECT "row".id, "row".first_name, "row".last_name
    FROM (${getYouthRows()}) "row"
    ORDER BY LOWER("row".first_name), LOWER("row".last_name), "row".id
  `;
}
