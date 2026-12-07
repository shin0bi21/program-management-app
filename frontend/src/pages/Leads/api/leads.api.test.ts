// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../http/client';
import { deleteLead, setLead, signUpLead, updateLeadStatus } from './leads.api';

vi.mock('../../../http/client', () => ({
  apiClient: { delete: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

describe('leads API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses focused signup, status, and delete endpoints', () => {
    signUpLead('lead-1', { programId: 'program-1', cycleId: 'cycle-1' });
    updateLeadStatus('lead-1', 'contacted');
    deleteLead('lead-1');

    expect(apiClient.post).toHaveBeenCalledWith('/leads/lead-1/sign-up', {
      programId: 'program-1',
      cycleId: 'cycle-1',
    });
    expect(apiClient.patch).toHaveBeenCalledWith('/leads/lead-1/status', { status: 'contacted' });
    expect(apiClient.delete).toHaveBeenCalledWith('/leads/lead-1');
  });

  it('uses the Lead collection and record endpoints for create and update', () => {
    const input = {
      youthFirstName: 'Maya',
      youthLastName: 'Thompson',
      dateOfBirth: `${new Date().getFullYear() - 15}-01-01`,
      school: 'Central High',
      contactPhoneNumber: '416-555-0100',
      contactRelationship: 'parent' as const,
      discoverySource: 'school' as const,
      notes: 'Interested in summer programming.',
    };

    setLead(input);
    setLead(input, 'lead-1');

    expect(apiClient.post).toHaveBeenCalledWith('/leads', input);
    expect(apiClient.put).toHaveBeenCalledWith('/leads/lead-1', input);
  });
});
