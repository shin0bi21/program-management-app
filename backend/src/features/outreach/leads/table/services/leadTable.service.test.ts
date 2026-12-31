import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from '../../../../../common/test/db.ts';
import type { SetLeadInput } from '../../common/contracts/lead.schemas.ts';
import type { LeadTableQuery } from '../contracts/leadTable.schemas.ts';
import { getLeadTableData } from './leadTable.service.ts';
import { createLead } from '../../common/services/lead.service.ts';
import { birthDateForAge } from '../../../../../common/test/fixtures/dateFixtures.ts';

const baseQuery: LeadTableQuery = {
  search: '',
  submitterRoles: [],
  statuses: [],
  programIds: [],
  sort: 'created',
  direction: 'desc',
};

describe('getLeadTableData', () => {
  const createdLeadIds: string[] = [];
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
    const [program] = await sql<{ id: string }[]>`
      SELECT id
      FROM programs
      WHERE enrollment_required = TRUE
        AND 14 BETWEEN min_age AND max_age
      ORDER BY min_age DESC, max_age ASC, title ASC
      LIMIT 1
    `;
    if (!program) throw new Error('Eligible program missing');
    eligibleProgramId = program.id;
  });

  afterEach(async () => {
    await sql`DELETE FROM leads WHERE id = ANY(${sql.array(createdLeadIds)}::uuid[])`;
    createdLeadIds.length = 0;
  });

  it('lists a page of leads and filters by status, search, program UUID, and submitter role', async () => {
    const created = await createLead(baseInput, 'guardian');
    createdLeadIds.push(created.id);

    const { rows } = await getLeadTableData(baseQuery);
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, contactPhoneNumber: baseInput.contactPhoneNumber }),
    ]));

    const { rows: byStatusAndSearch } = await getLeadTableData({
      ...baseQuery,
      statuses: ['new'],
      search: 'ListProspect FilterCase',
    });
    expect(byStatusAndSearch).toEqual([
      expect.objectContaining({ id: created.id, youthFirstName: 'ListProspect', status: 'new' }),
    ]);

    const { rows: byProgram } = await getLeadTableData({ ...baseQuery, programIds: [eligibleProgramId] });
    expect(byProgram).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, recommendedProgramId: eligibleProgramId }),
    ]));
    expect(byProgram.every(lead => lead.recommendedProgramId === eligibleProgramId)).toBe(true);

    const { rows: bySubmitter } = await getLeadTableData({
      ...baseQuery,
      submitterRoles: ['guardian'],
    });
    expect(bySubmitter).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, submittedByRole: 'guardian' }),
    ]));
    expect(bySubmitter.every(lead => lead.submittedByRole === 'guardian')).toBe(true);
  });

  it('orders leads by date of birth in both directions', async () => {
    const older = await createLead({ ...baseInput, youthFirstName: 'BirthOrder', dateOfBirth: birthDateForAge(15) }, 'guardian');
    const younger = await createLead({ ...baseInput, youthFirstName: 'BirthOrder', dateOfBirth: birthDateForAge(13) }, 'guardian');
    createdLeadIds.push(older.id, younger.id);
    const query = { ...baseQuery, search: 'BirthOrder', sort: 'dateOfBirth' as const };

    const ascending = await getLeadTableData({ ...query, direction: 'asc' });
    const descending = await getLeadTableData({ ...query, direction: 'desc' });

    expect(ascending.rows.map(lead => lead.id)).toEqual([older.id, younger.id]);
    expect(descending.rows.map(lead => lead.id)).toEqual([younger.id, older.id]);
  });

  it('projects legacy null DOB with null age and recommended program', async () => {
    const created = await createLead({ ...baseInput, youthFirstName: 'LegacyNullDob' }, 'guardian');
    createdLeadIds.push(created.id);
    await sql`UPDATE leads SET date_of_birth = NULL WHERE id = ${created.id}`;

    const { rows } = await getLeadTableData({ ...baseQuery, search: 'LegacyNullDob' });
    expect(rows).toEqual(expect.arrayContaining([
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
