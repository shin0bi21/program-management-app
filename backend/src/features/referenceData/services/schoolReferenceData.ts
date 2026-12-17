import { sql } from '../../../common/db/client.ts';
import type { SchoolReference } from '../../../contracts/referenceData/referenceData.schemas.ts';

export function getSchoolReferenceData() {
  return sql<SchoolReference[]>`
    SELECT id, name FROM schools ORDER BY name, id
  `;
}
