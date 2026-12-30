import type { Lead } from '../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

/**
 * Builds a complete external lead for a 14-year-old recommended to one program.
 * @param overrides - Lead fields supplied by the test scenario.
 * @example makeLead({ status: 'contacted' }) // a lead already contacted
 */
export function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead-1',
    origin: 'external',
    submittedByRole: 'parent',
    convertedYouthId: null,
    youthFirstName: 'Avery',
    youthLastName: 'Outreach',
    age: 14,
    dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
    school: 'Test School',
    recommendedProgramId: 'program-1',
    recommendedProgram: 'Future Ready',
    contactPhoneNumber: '416-555-0142',
    contactRelationship: 'guardian',
    discoverySource: 'online',
    notes: null,
    status: 'new',
    statusUpdatedAt: '2026-08-01T12:00:00.000Z',
    createdAt: '2026-08-01T12:00:00.000Z',
    ...overrides,
  };
}
