/**
 * Schools suite helpers.
 */
import { sql } from '../../../common/test/db';

export { generateToken, generateExpiredToken } from '../../../common/test/fixtures/authFixtures';

export async function deleteTestSchool(schoolId: string): Promise<void> {
  await sql`DELETE FROM schools WHERE id = ${schoolId}`;
}

export { sql };
