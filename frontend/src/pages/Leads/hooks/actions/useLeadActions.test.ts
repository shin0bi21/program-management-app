import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { deleteLead, setLead, setLeadStatus, signUpLead } from '../../api/leads.api';
import type { Lead } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { ProgramCycleAssignment } from '../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type ConfirmModal from '../../../../common/components/ConfirmModal/ConfirmModal';
import type { LeadModalProps } from '../../components/LeadModal/LeadModal';
import type { SignUpLeadModalProps } from '../../components/SignUpLeadModal/SignUpLeadModal';
import useLeadActions from './useLeadActions';

type LeadActionsOptions = Parameters<typeof useLeadActions>[0];

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));

vi.mock('../../api/leads.api', () => ({
  deleteLead: vi.fn(),
  setLead: vi.fn(),
  signUpLead: vi.fn(),
  setLeadStatus: vi.fn(),
}));

const lead = { id: 'lead-1', youthFirstName: 'Avery', youthLastName: 'Outreach', status: 'new', school: 'Central', createdAt: '2026-01-01' } as Lead;
const tableKey = ['leads', 'table', 'external'] as const;

beforeEach(() => vi.clearAllMocks());

it('updates the saved lead row and selected context after a status save', async () => {
  const { client, wrapper } = setup();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const onLeadSynced = vi.fn<NonNullable<LeadActionsOptions['onLeadSynced']>>();
  const savedLead = { ...lead, status: 'contacted' } as Lead;
  vi.mocked(setLeadStatus).mockResolvedValue(savedLead);
  const { result } = renderHook(() => useLeadActions({ tableQueryKey: tableKey, onLeadSynced }), { wrapper });

  await act(async () => result.current.setStatus(lead, 'contacted'));

  expect(onLeadSynced).toHaveBeenCalledWith(savedLead);
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: tableKey });
  expect(setLeadStatus).toHaveBeenCalledWith(lead.id, 'contacted');
});

it('saves lead modal edits through setLead and updates selected context', async () => {
  const { wrapper } = setup();
  const onLeadSynced = vi.fn<NonNullable<LeadActionsOptions['onLeadSynced']>>();
  const savedLead = { ...lead, school: 'Updated High' } as Lead;
  vi.mocked(setLead).mockResolvedValue(savedLead);
  const { result } = renderHook(() => useLeadActions({ tableQueryKey: tableKey, onLeadSynced }), { wrapper });

  act(() => result.current.edit(lead));
  const props = openModal.mock.lastCall?.[1] as LeadModalProps;
  await act(async () => props.onSave({
    youthFirstName: 'Avery',
    youthLastName: 'Outreach',
    dateOfBirth: '2012-01-01',
    school: 'Updated High',
    contactPhoneNumber: '416-555-0142',
    contactRelationship: 'guardian',
    discoverySource: 'online',
    notes: null,
  }));

  expect(setLead).toHaveBeenCalledWith(expect.objectContaining({ school: 'Updated High' }), lead.id);
  expect(onLeadSynced).toHaveBeenCalledWith(savedLead);
});

it('removes the lead row and clears selected context after a confirmed delete', async () => {
  const { client, wrapper } = setup();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const onLeadRemoved = vi.fn<NonNullable<LeadActionsOptions['onLeadRemoved']>>();
  const { result } = renderHook(() => useLeadActions({ tableQueryKey: tableKey, onLeadRemoved }), { wrapper });

  act(() => result.current.delete(lead));
  const action = openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>;
  await act(async () => action.onConfirm());

  expect(deleteLead).toHaveBeenCalledWith(lead.id);
  expect(onLeadRemoved).toHaveBeenCalledWith(lead.id);
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: tableKey });
});

it('signs up the targeted lead and invalidates affected collections', async () => {
  const { client, wrapper } = setup();
  const programCycle: ProgramCycleAssignment = {
    programId: 'program-1', program: 'Future Ready', enrollmentRequired: true,
    minAge: 12, maxAge: 15, cycleId: 'cycle-1', cycle: 'Summer', startsOn: '2026-06-30', endsOn: '2026-08-31', status: 'active', enrolledCount: 1,
    uniqueAttendeeCount: 0,
  };
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const onLeadSynced = vi.fn<NonNullable<LeadActionsOptions['onLeadSynced']>>();
  const { result } = renderHook(() => useLeadActions({ tableQueryKey: tableKey, onLeadSynced }), { wrapper });
  const signedUp = { ...lead, status: 'signed_up' as const, convertedYouthId: 'youth-1' };
  vi.mocked(signUpLead).mockResolvedValue({ lead: signedUp, updatedProgramCycle: programCycle });

  act(() => result.current.signUp(lead));
  const props = openModal.mock.lastCall?.[1] as SignUpLeadModalProps;
  await act(async () => props.onSave({ programId: 'program-1', cycleId: 'cycle-1' }));

  expect(signUpLead).toHaveBeenCalledWith(lead.id, { programId: 'program-1', cycleId: 'cycle-1' });
  expect(onLeadSynced).toHaveBeenCalledWith(signedUp);
  expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
    ['youth', 'table'],
  ]);
});

/**
 * Creates an isolated query cache and React provider for an action example.
 * @example const { client, wrapper } = setup()
 */
function setup() {
  const client = createTestQueryClient();
  const wrapper = createQueryClientWrapper(client);
  return { client, wrapper };
}
