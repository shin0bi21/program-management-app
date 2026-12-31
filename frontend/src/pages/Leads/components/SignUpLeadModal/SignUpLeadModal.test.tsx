import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProgramCycleAssignments } from '../../../Programming/Programs/api/programCycleAssignments.api';
import { signUpLead } from '../../api/leads.api';
import SignUpLeadModal, { type SignUpLeadModalProps } from './SignUpLeadModal';
import { makeProgramCycle } from '../../../../tests/factories/programCycle';
import { makeLead } from '../../../../tests/factories/lead';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';

const LEAD_SIGNUP_COHORTS_QUERY_KEY = ['lead-signup-programCycles'] as const;

vi.mock('../../../Programming/Programs/api/programCycleAssignments.api', () => ({
  getProgramCycleAssignments: vi.fn(),
}));

vi.mock('../../api/leads.api', () => ({ signUpLead: vi.fn() }));

const lead = makeLead();
const signedUp = makeLead({ status: 'signed_up', convertedYouthId: 'youth-1' });

const programCycle = makeProgramCycle({ program: 'Future Ready' });

describe('SignUpLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(signUpLead).mockResolvedValue(signedUp);
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      programCycle,
      { ...programCycle, cycleId: 'programCycle-completed', cycle: 'Spring 2026', status: 'completed' },
      { ...programCycle, cycleId: 'programCycle-open', cycle: 'Drop In', enrollmentRequired: false },
    ]);
  });

  it('signs up with the selected enrollment and names it in the success message', async () => {
    const onSaved = openSignUp();
    const picker = screen.getByRole('combobox', { name: 'Program and cycle enrollment' });

    await waitFor(() => expect(picker).toBeEnabled());
    fireEvent.click(picker);
    fireEvent.click(screen.getByRole('option', { name: /Future Ready/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Youth profile successfully created and added to Future Ready - Summer 2026.')).toBeVisible();
    expect(signUpLead).toHaveBeenCalledExactlyOnceWith(lead.id, programCycle);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(signedUp);
  });

  it('explains that no program cycles match the youth age', async () => {
    openSignUp({
      ...lead,
      age: 16,
      dateOfBirth: `${new Date().getFullYear() - 16}-01-01`,
    });

    await waitFor(() => expect(screen.getByRole('combobox', {
      name: 'Program and cycle enrollment',
    })).toBeEnabled());
    expect(screen.getByText(
      'No program cycles match this youth’s age. Create the profile now and manage enrollment later.',
    )).toBeInTheDocument();
  });

  it('completes signup when optional program assignments fail to load', async () => {
    vi.mocked(getProgramCycleAssignments).mockRejectedValue(new Error('ProgramCycles unavailable'));
    const onSaved = openSignUp();

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Program and cycle enrollment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(signedUp));
    expect(signUpLead).toHaveBeenCalledExactlyOnceWith(lead.id, null);
  });

  it('keeps the form open and reports nothing when the sign-up fails', async () => {
    vi.mocked(signUpLead).mockRejectedValue(new Error('offline'));
    const onSaved = openSignUp();

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Program and cycle enrollment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens sign-up for the supplied lead, and returns its saved callback. */
function openSignUp(target = lead) {
  const onSaved = vi.fn<SignUpLeadModalProps['onSaved']>();
  renderOpenModal(SignUpLeadModal, { queryKey: LEAD_SIGNUP_COHORTS_QUERY_KEY, lead: target, onSaved });
  return onSaved;
}
