import { sql } from '../../../db/client.ts';
import type { SchoolReference } from '../contracts/schoolReferenceData.schemas.ts';

export function getSchoolReferenceData() {
  return sql<SchoolReference[]>`
    SELECT id, name FROM schools ORDER BY name, id
  `;
}
