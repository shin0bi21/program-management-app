import { sql } from '../../../common/db/client.ts';
import { getYouthRows, type YouthRow } from '../../youth/services/youthRowQuery.ts';

/**
 * Lists every youth profile as a selector choice, ordered by name.
 * @example getYouthReferenceData() // [{ id, firstName: 'Avery', lastName: 'Lee' }, ...]
 */
export function getYouthReferenceData() {
  return sql<Pick<YouthRow, 'id' | 'firstName' | 'lastName'>[]>`
    SELECT "row".id, "row".first_name, "row".last_name
    FROM (${getYouthRows()}) "row"
    ORDER BY LOWER("row".first_name), LOWER("row".last_name), "row".id
  `;
}
