import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../../../common/errors.ts';
import { createHoursFixture, deleteHoursFixture, type HoursFixture } from '../../../../common/test/fixtures/hoursFixtures.ts';
import { hoursBodyStaffGuard, hoursOverviewGuard, hoursQueryStaffGuard } from './hours.policies.ts';

describe('Hours policies', () => {
  let fixture: HoursFixture;
  beforeAll(async () => { fixture = await createHoursFixture(); });
  afterAll(async () => { await deleteHoursFixture(fixture); });

  it('limits staff writes to their own hours while administrators write for anyone', async () => {
    const { firstStaff, secondStaff, admin } = fixture;
    await expect(hoursBodyStaffGuard({ user: firstStaff.auth, body: { staffId: firstStaff.userId } })).resolves.toBeUndefined();
    await expect(hoursBodyStaffGuard({ user: firstStaff.auth, body: {} })).resolves.toBeUndefined();
    await expect(hoursBodyStaffGuard({ user: firstStaff.auth, body: { staffId: secondStaff.userId } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(hoursQueryStaffGuard({ user: firstStaff.auth, query: { staffId: secondStaff.userId } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(hoursQueryStaffGuard({ user: admin.auth, query: { staffId: secondStaff.userId } })).resolves.toBeUndefined();
  });

  it('shows dashboards for shared staff and conceals unreadable staff', async () => {
    const { firstStaff, secondStaff, unrelatedStaff } = fixture;
    await expect(hoursOverviewGuard({ user: firstStaff.auth, query: { staffId: secondStaff.userId } })).resolves.toBeUndefined();
    await expect(hoursOverviewGuard({ user: firstStaff.auth, query: { staffId: unrelatedStaff.userId } })).rejects.toBeInstanceOf(NotFoundError);
  });
});
