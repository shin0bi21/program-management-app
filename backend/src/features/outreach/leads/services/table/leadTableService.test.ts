import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { LeadQuery, SetLeadInput } from '../../lead.schemas.ts';
import { getLeadTableData } from './leadTableService.ts';
import type { LeadRow } from '../leadRowQuery.ts';
import { setLead } from '../leadService.ts';

const baseQuery: LeadQuery = {
  search: '',
  origins: [],
  submitterRoles: [],
  statuses: [],
  programIds: [],
  sort: 'created',
  direction: 'desc',
};

describe('getLeadTableData', () => {
  let staffUser: AccessTokenPayload;
  let eligibleProgramId: string;

  const baseInput: SetLeadInput = {
    youthFirstName: 'ListProspect',
    youthLastName: 'FilterCase',
    dateOfBirth: birthDateForAge(14),
    school: 'Community School',
    contactPhoneNumber: '416-555-0199',
    contactRelationship: 'guardian',
    discoverySource: 'community_outreach',
    notes: 'Met at an outreach event',
  };

  beforeAll(async () => {
    const staff = await seedTestUser({ email: `lead-list-staff-${Date.now()}@test.local`, role: 'staff' });
    staffUser = {
      userId: staff.userId,
      email: staff.email,
      role: 'staff',
      permissions: ['read:outreach', 'write:outreach'],
      tokenType: 'access',
      iat: 0,
      exp: 0,
      jti: 'lead-list-test',
    };
    const [program] = await sql<{ id: string }[]>`
      SELECT id
      FROM programs
      WHERE enrollment_required = TRUE
        AND 14 BETWEEN min_age AND max_age
      ORDER BY min_age DESC, max_age ASC, title ASC
      LIMIT 1
    `;
    eligibleProgramId = program.id;
  });

  afterEach(async () => {
    await sql`DELETE FROM leads WHERE created_by = ${staffUser.userId}`;
  });

  afterAll(async () => {
    await deleteTestUser(staffUser.userId);
  });

  it('lists paginated leads and filters by status, search, program UUID, origin, and submitter role', async () => {
    const created = await setLead(baseInput, staffUser);

    const paged = await getLeadTableData({ ...baseQuery, paginate: 'true' }) as { rows: LeadRow[]; nextCursor: string | null };
    expect(paged.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, contactPhoneNumber: baseInput.contactPhoneNumber, origin: 'internal' }),
    ]));

    const byStatusAndSearch = await getLeadTableData({
      ...baseQuery,
      statuses: ['new'],
      search: 'ListProspect FilterCase',
    }) as LeadRow[];
    expect(byStatusAndSearch).toEqual([
      expect.objectContaining({ id: created.id, youthFirstName: 'ListProspect', status: 'new' }),
    ]);

    const byProgram = await getLeadTableData({ ...baseQuery, programIds: [eligibleProgramId] }) as LeadRow[];
    expect(byProgram).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, recommendedProgramId: eligibleProgramId }),
    ]));
    expect(byProgram.every(lead => lead.recommendedProgramId === eligibleProgramId)).toBe(true);

    const byOriginAndSubmitter = await getLeadTableData({
      ...baseQuery,
      origins: ['internal'],
      submitterRoles: ['staff'],
    }) as LeadRow[];
    expect(byOriginAndSubmitter).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, submittedByRole: 'staff' }),
    ]));
    expect(byOriginAndSubmitter.every(lead => lead.submittedByRole === 'staff')).toBe(true);
  });

  it('projects legacy null DOB with null age and recommended program', async () => {
    const created = await setLead({ ...baseInput, youthFirstName: 'LegacyNullDob' }, staffUser);
    await sql`UPDATE leads SET date_of_birth = NULL WHERE id = ${created.id}`;

    const listed = await getLeadTableData({ ...baseQuery, search: 'LegacyNullDob' }) as LeadRow[];
    expect(listed).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: created.id,
        dateOfBirth: null,
        age: null,
        recommendedProgramId: null,
        recommendedProgram: null,
      }),
    ]));
  });
});

function birthDateForAge(age: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  return `${Number(today.slice(0, 4)) - age}-01-01`;
}
