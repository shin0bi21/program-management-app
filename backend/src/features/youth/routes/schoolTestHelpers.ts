/**
 * Schools suite helpers.
 */
import { sql } from '../../../common/test/db.ts';

export { generateToken, generateExpiredToken } from '../../../common/test/fixtures/authFixtures.ts';

export async function deleteTestSchool(schoolId: string): Promise<void> {
  await sql`DELETE FROM schools WHERE id = ${schoolId}`;
}

export { sql };
