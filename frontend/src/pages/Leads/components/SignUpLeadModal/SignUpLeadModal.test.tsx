import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProgramCycleAssignments } from '../../../Programming/Programs/api/programCycleAssignments.api';
import type { Lead } from '../../types';
import SignUpLeadModal from './SignUpLeadModal';
import { renderWithQueryClient } from '../../../../tests/queryClientTestUtils';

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
  state: 'active' as const,
  enrolledCount: 10,
  uniqueAttendeeCount: 0,
};

describe('SignUpLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      programCycle,
      { ...programCycle, cycleId: 'programCycle-completed', cycle: 'Spring 2026', state: 'completed' },
      { ...programCycle, cycleId: 'programCycle-open', cycle: 'Drop In', enrollmentRequired: false },
    ]);
  });

  it('renders only matching enrollment programCycles', async () => {
    renderWithQueryClient(<SignUpLeadModal queryKey={LEAD_SIGNUP_COHORTS_QUERY_KEY} lead={lead} onClose={vi.fn()} onSave={vi.fn()} />);

    const programCycleSelect = screen.getByRole('button', { name: 'Program and cycle enrollment' });
    await waitFor(() => expect(programCycleSelect).toBeEnabled());
    fireEvent.click(programCycleSelect);
    const programCycleOption = await screen.findByRole('menuitemradio', { name: /Future Ready — Summer 2026/ });
    expect(programCycleOption).toBeInTheDocument();

    fireEvent.click(programCycleOption);
    expect(programCycleSelect).toHaveTextContent('Future Ready — Summer 2026');
  });

  it('quietly excludes programCycles outside the lead age range', async () => {
    const user = {
      ...lead,
      age: 16,
      dateOfBirth: `${new Date().getFullYear() - 16}-01-01`,
    };
    renderWithQueryClient(<SignUpLeadModal queryKey={LEAD_SIGNUP_COHORTS_QUERY_KEY} lead={user} onClose={vi.fn()} onSave={vi.fn()} />);

    await waitFor(() => expect(screen.getByRole('button', {
      name: 'Program and cycle enrollment',
    })).toBeEnabled());
    expect(screen.getByText(
      'No program cycles match this youth’s age. Create the profile now and manage enrollment later.',
    )).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Program and cycle enrollment' }));

    expect(screen.queryByRole('menuitemradio', {
      name: /Future Ready — Summer 2026/,
    })).not.toBeInTheDocument();
  });

  it('completes signup when optional program assignments fail to load', async () => {
    vi.mocked(getProgramCycleAssignments).mockRejectedValue(new Error('ProgramCycles unavailable'));

    const onSave = vi.fn<ComponentProps<typeof SignUpLeadModal>['onSave']>().mockResolvedValue(undefined);
    renderWithQueryClient(<SignUpLeadModal queryKey={LEAD_SIGNUP_COHORTS_QUERY_KEY} lead={lead} onClose={vi.fn()} onSave={onSave} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Program and cycle enrollment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(null));
    expect(screen.queryByText('ProgramCycles unavailable')).not.toBeInTheDocument();
  });
});
