import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProgramCycleAssignments } from '../../../Programming/Programs/api/programCycleAssignments.api';
import type { Lead } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import SignUpLeadModal from './SignUpLeadModal';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';

const LEAD_SIGNUP_COHORTS_QUERY_KEY = ['lead-signup-programCycles'] as const;

vi.mock('../../../Programming/Programs/api/programCycleAssignments.api', () => ({
  getProgramCycleAssignments: vi.fn(),
}));

const lead: Lead = {
  id: 'lead-1',
  origin: 'internal',
  submittedByRole: 'staff',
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
  statusUpdatedAt: '2026-07-24T12:00:00.000Z',
  createdAt: '2026-07-24T12:00:00.000Z',
};

const programCycle = {
  programId: 'program-1',
  program: 'Future Ready',
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  cycleId: 'cycle-summer-2026',
  cycle: 'Summer 2026',
  startsOn: '2026-06-30',
  endsOn: '2026-08-31',
  status: 'active' as const,
  enrolledCount: 10,
  uniqueAttendeeCount: 0,
};

describe('SignUpLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      programCycle,
      { ...programCycle, cycleId: 'programCycle-completed', cycle: 'Spring 2026', status: 'completed' },
      { ...programCycle, cycleId: 'programCycle-open', cycle: 'Drop In', enrollmentRequired: false },
    ]);
  });

  it('explains that no program cycles match the youth age', async () => {
    const user = {
      ...lead,
      age: 16,
      dateOfBirth: `${new Date().getFullYear() - 16}-01-01`,
    };
    renderOpenModal(SignUpLeadModal, { queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY, lead: user, onSave: vi.fn() });

    await waitFor(() => expect(screen.getByRole('button', {
      name: 'Program and cycle enrollment',
    })).toBeEnabled());
    expect(screen.getByText(
      'No program cycles match this youth’s age. Create the profile now and manage enrollment later.',
    )).toBeInTheDocument();
  });

  it('submits the selected enrollment and names it in the success message', async () => {
    const onSave = vi.fn<ComponentProps<typeof SignUpLeadModal>['onSave']>().mockResolvedValue(undefined);
    renderOpenModal(SignUpLeadModal, { queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY, lead, onSave });
    const picker = screen.getByRole('button', { name: 'Program and cycle enrollment' });

    await waitFor(() => expect(picker).toBeEnabled());
    fireEvent.click(picker);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Future Ready/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Youth profile successfully created and added to Future Ready - Summer 2026.')).toBeVisible();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ programId: programCycle.programId, cycleId: programCycle.cycleId });
  });

  it('completes signup when optional program assignments fail to load', async () => {
    vi.mocked(getProgramCycleAssignments).mockRejectedValue(new Error('ProgramCycles unavailable'));

    const onSave = vi.fn<ComponentProps<typeof SignUpLeadModal>['onSave']>().mockResolvedValue(undefined);
    renderOpenModal(SignUpLeadModal, { queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY, lead, onSave });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Program and cycle enrollment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(null));
  });
});
