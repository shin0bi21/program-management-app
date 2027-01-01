import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../test/db.ts';
import type { SessionUser } from '../types/auth.ts';
import { getAuditHistory } from './auditHistory.ts';
import { setRow, transaction } from './dataService.ts';

describe('getAuditHistory', () => {
  let admin: SessionUser;
  let creatorId: string;
  let editorId: string;
  const schoolIds: string[] = [];

  /** Creates a school, or renames the one given, as one audited save. */
  const saveSchool = async (name: string, userId: string | null, id?: string) => {
    const row = await transaction(userId, trx => setRow(trx, 'schools', { name }, id));
    if (!id) schoolIds.push(row.id);
    return row.id;
  };
  const getSchoolHistory = (id: string) => getAuditHistory(admin, {
    recordTable: 'schools',
    tables: [{
      table: 'schools',
      label: 'School',
      keys: sql`SELECT jsonb_build_object('id', ${id}::uuid)`,
      fields: sql`json_build_object('Name', TRIM(side.saved->>'name'))`,
    }],
  });

  beforeAll(async () => {
    const creator = await seedTestUser({ firstName: 'Cass', lastName: 'Creator' });
    creatorId = creator.userId;
    admin = { userId: creatorId, email: creator.email, role: creator.role, permissions: [] };
    editorId = (await seedTestUser({ firstName: 'Eddie', lastName: 'Editor' })).userId;
  });

  afterAll(async () => {
    await sql`DELETE FROM schools WHERE id = ANY(${sql.array(schoolIds)}::uuid[])`;
    await deleteTestUser(editorId);
    await deleteTestUser(creatorId);
  });

  it('lists saves newest first with their author, including the save that created the record', async () => {
    const name = `Audit History ${Date.now()}`;
    const id = await saveSchool(name, creatorId);
    const edit = { id: expect.any(String), action: 'edit', createdAt: expect.any(String) };
    await expect(getSchoolHistory(id)).resolves.toEqual([
      { ...edit, action: 'create', createdBy: 'Cass Creator', changes: [{ table: 'School', field: 'Name', old: null, new: name }] },
    ]);

    await saveSchool(`${name} B`, creatorId, id);
    await saveSchool(`${name} C`, editorId, id);
    await saveSchool(`${name} D`, null, id);

    await expect(getSchoolHistory(id)).resolves.toEqual([
      { ...edit, createdBy: 'Unknown', changes: [{ table: 'School', field: 'Name', old: `${name} C`, new: `${name} D` }] },
      { ...edit, createdBy: 'Eddie Editor', changes: [{ table: 'School', field: 'Name', old: `${name} B`, new: `${name} C` }] },
      { ...edit, createdBy: 'Cass Creator', changes: [{ table: 'School', field: 'Name', old: name, new: `${name} B` }] },
      { ...edit, action: 'create', createdBy: 'Cass Creator', changes: [{ table: 'School', field: 'Name', old: null, new: name }] },
    ]);
  });

  it('leaves out saves that changed none of the shown fields, and other records in the same save', async () => {
    const name = `Audit Scope ${Date.now()}`;
    const id = await saveSchool(name, creatorId);
    const otherId = await saveSchool(`${name} Other`, creatorId);

    await saveSchool(`${name} `, creatorId, id);
    await expect(getSchoolHistory(id)).resolves.toEqual([
      expect.objectContaining({ changes: [{ table: 'School', field: 'Name', old: null, new: name }] }),
    ]);

    await transaction(editorId, async trx => {
      await setRow(trx, 'schools', { name: `${name} Renamed` }, id);
      await setRow(trx, 'schools', { name: `${name} Other Renamed` }, otherId);
    });
    await expect(getSchoolHistory(id)).resolves.toEqual([
      expect.objectContaining({ changes: [{ table: 'School', field: 'Name', old: name, new: `${name} Renamed` }] }),
      expect.objectContaining({ changes: [{ table: 'School', field: 'Name', old: null, new: name }] }),
    ]);
  });
});
