import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { deleteTestYouth } from '../../../../common/test/fixtures/youthFixtures.ts';
import type { SessionUser } from '../../../../common/types/auth.ts';
import { setYouth } from '../../common/services/youth.service.ts';
import type { SetYouthInput, YouthProfile } from '../../common/contracts/youth.schemas.ts';
import { getYouthAuditData } from './youthAudit.service.ts';

describe('Youth audit service', () => {
  let user: SessionUser;
  let schoolId: string;
  let youth: YouthProfile;
  const schoolName = `Audit School ${Date.now()}`;
  const input: SetYouthInput = {
    firstName: 'Jamie',
    lastName: 'Test',
    dateOfBirth: '2012-06-15',
    addresses: [{ address: '123 Main St' }],
    contacts: [{ phoneNumber: '4165550100', type: 'parent' }],
  };

  beforeAll(async () => {
    const admin = await seedTestUser();
    user = { userId: admin.userId, email: admin.email, role: admin.role, permissions: [] };
    const [school] = await sql<{ id: string }[]>`INSERT INTO schools (name) VALUES (${schoolName}) RETURNING id`;
    if (!school) throw new Error('Expected seeded school');
    schoolId = school.id;
  });
  beforeEach(async () => { youth = await setYouth(input, user); });
  afterEach(async () => { await deleteTestYouth(youth.id); });
  afterAll(async () => {
    await sql`DELETE FROM schools WHERE id = ${schoolId}`;
    await deleteTestUser(user.userId);
  });

  it('lists every profile field one save changed, with school names instead of IDs', async () => {
    await setYouth({
      ...input,
      firstName: 'Jay',
      dateOfBirth: '2012-06-16',
      schoolId,
      addresses: [{ id: youth.addresses![0]!.id, address: '456 Oak Ave' }],
      contacts: [{ id: youth.contacts![0]!.id, phoneNumber: '4165550101', type: 'guardian' }],
    }, user, youth.id);

    const edits = await getYouthAuditData(youth.id, user);

    expect(edits).toHaveLength(2);
    expect(edits[0]!.changes).toEqual([
      { table: 'User', field: 'First name', old: 'Jamie', new: 'Jay' },
      { table: 'Youth profile', field: 'Date of birth', old: '2012-06-15', new: '2012-06-16' },
      { table: 'Youth profile', field: 'School', old: null, new: schoolName },
      { table: 'Contact', field: 'Phone number', old: '4165550100', new: '4165550101' },
      { table: 'Contact', field: 'Relationship', old: 'Parent', new: 'Guardian' },
      { table: 'Address', field: 'Address', old: '123 Main St', new: '456 Oak Ave' },
    ]);
  });

  it('lists removed and added contacts and addresses once each', async () => {
    await setYouth({
      ...input,
      addresses: [{ address: '789 Elm St' }],
      contacts: [{ phoneNumber: '4165550102', type: 'sibling' }],
    }, user, youth.id);

    const [edit] = await getYouthAuditData(youth.id, user);

    expect(edit!.changes).toEqual([
      { table: 'Contact', field: 'Phone number', old: null, new: '4165550102' },
      { table: 'Contact', field: 'Relationship', old: null, new: 'Sibling' },
      { table: 'Contact', field: 'Phone number', old: '4165550100', new: null },
      { table: 'Contact', field: 'Relationship', old: 'Parent', new: null },
      { table: 'Address', field: 'Address', old: null, new: '789 Elm St' },
      { table: 'Address', field: 'Address', old: '123 Main St', new: null },
    ]);
  });
});
