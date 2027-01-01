import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createHoursFixture, clearHoursRecords, deleteHoursFixture, hoursInput, type HoursFixture,
} from '../../../../../common/test/fixtures/hoursFixtures.ts';
import { setHours } from '../../common/services/hours.service.ts';
import { getHoursAuditData } from './hoursAudit.service.ts';

describe('Hours audit service', () => {
  let fixture: HoursFixture;
  beforeAll(async () => { fixture = await createHoursFixture(); });
  afterEach(async () => { await clearHoursRecords(fixture); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('lists every field one save changed, with names instead of IDs', async () => {
    const { admin, firstStaff, secondStaff, program, programId, operationsId, date, nextDate } = fixture;
    const entry = await setHours(hoursInput(fixture, { programId: operationsId, hours: 2.5 }), firstStaff.auth);
    await setHours(hoursInput(fixture, {
      staffId: secondStaff.userId, programId, category: 'planning_prep', date: nextDate, hours: 3, note: 'Corrected',
    }), admin.auth, entry.id);

    const [edit, create] = await getHoursAuditData(entry.id);

    expect(edit).toMatchObject({
      action: 'edit',
      createdBy: 'Test User',
      changes: [
        { table: 'Hours', field: 'Staff', old: 'Zoe Wilson', new: 'Alex Morgan' },
        { table: 'Hours', field: 'Date', old: date, new: nextDate },
        { table: 'Hours', field: 'Program', old: 'Operations', new: program },
        { table: 'Hours', field: 'Category', old: 'Meeting', new: 'Planning / Prep' },
        { table: 'Hours', field: 'Hours', old: '2.5', new: '3' },
        { table: 'Hours', field: 'Note', old: 'Hours fixture', new: 'Corrected' },
      ],
    });
    expect(create).toMatchObject({ action: 'create', createdBy: 'Zoe Wilson' });
  });

  it('leaves out saves to other entries', async () => {
    const entry = await setHours(hoursInput(fixture), fixture.firstStaff.auth);
    const other = await setHours(hoursInput(fixture), fixture.firstStaff.auth);
    await setHours(hoursInput(fixture, { hours: 4 }), fixture.firstStaff.auth, other.id);

    expect((await getHoursAuditData(entry.id)).map(save => save.action)).toEqual(['create']);
  });
});
