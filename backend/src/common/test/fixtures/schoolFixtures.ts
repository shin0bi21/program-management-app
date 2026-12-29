import { sql } from '../db.ts';

export { createTestSession } from './authFixtures.ts';

/** Deletes a school created by a test suite. @example await deleteTestSchool(schoolId) */
export async function deleteTestSchool(schoolId: string): Promise<void> {
  await sql`DELETE FROM schools WHERE id = ${schoolId}`;
}

export { sql };
