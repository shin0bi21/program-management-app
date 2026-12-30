import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../tests/tableTestUtils';
import { deleteLead, setLead, setLeadStatus, signUpLead } from '../../api/leads.api';
import type { Lead, SetLeadInput } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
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

const lead: Lead = {
  id: 'lead-1', origin: 'external', submittedByRole: 'parent', convertedYouthId: null,
  youthFirstName: 'Avery', youthLastName: 'Outreach', age: 14, dateOfBirth: '2012-01-01', school: 'Central',
  recommendedProgramId: 'program-1', recommendedProgram: 'Future Ready',
  contactPhoneNumber: '416-555-0142', contactRelationship: 'guardian',
  discoverySource: 'online', notes: null, status: 'new',
  statusUpdatedAt: '2026-01-01T12:00:00.000Z', createdAt: '2026-01-01T12:00:00.000Z',
};
const tableKey = ['leads', 'table', 'external'] as const;

const input: SetLeadInput = {
  youthFirstName: 'Avery',
  youthLastName: 'Outreach',
  dateOfBirth: '2012-01-01',
  school: 'Central',
  contactPhoneNumber: '416-555-0142',
  contactRelationship: 'guardian',
  discoverySource: 'online',
  notes: null,
};

describe('useLeadActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reloads the table after a lead is created', async () => {
    vi.mocked(setLead).mockResolvedValue({ ...lead, id: 'lead-2' });
    const { result, client } = renderActions();

    act(() => result.current.add());
    await act(async () => (openModal.mock.lastCall?.[1] as LeadModalProps).onSave(input));

    expect(setLead).toHaveBeenCalledWith(input, undefined);
    expect(readTable(client, tableKey).reloading).toBe(true);
  });

  it('updates the row and selected lead after an edit', async () => {
    const saved: Lead = { ...lead, school: 'Updated High' };
    const editInput = { ...input, school: 'Updated High' };
    vi.mocked(setLead).mockResolvedValue(saved);
    const { result, client, onLeadSynced } = renderActions();

    act(() => result.current.edit(lead));
    await act(async () => (openModal.mock.lastCall?.[1] as LeadModalProps).onSave(editInput));

    expect(setLead).toHaveBeenCalledWith(editInput, lead.id);
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(onLeadSynced).toHaveBeenCalledWith(saved);
  });

  it('updates the row and selected lead after a status change', async () => {
    const saved: Lead = { ...lead, status: 'contacted' };
    vi.mocked(setLeadStatus).mockResolvedValue(saved);
    const { result, client, onLeadSynced } = renderActions();

    await act(async () => result.current.setStatus(lead, 'contacted'));

    expect(setLeadStatus).toHaveBeenCalledWith(lead.id, 'contacted');
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(onLeadSynced).toHaveBeenCalledWith(saved);
  });

  it('updates the row and selected lead after sign-up', async () => {
    const saved: Lead = { ...lead, status: 'signed_up', convertedYouthId: 'youth-1' };
    const enrollment = { programId: 'program-1', cycleId: 'cycle-1' };
    vi.mocked(signUpLead).mockResolvedValue(saved);
    const { result, client, onLeadSynced } = renderActions();

    act(() => result.current.signUp(lead));
    await act(async () => (openModal.mock.lastCall?.[1] as SignUpLeadModalProps).onSave(enrollment));

    expect(signUpLead).toHaveBeenCalledWith(lead.id, enrollment);
    expect(readTable(client, tableKey)).toEqual({ rows: [saved], reloading: false });
    expect(onLeadSynced).toHaveBeenCalledWith(saved);
  });

  it('removes the row and clears the selected lead after a confirmed delete', async () => {
    const { result, client, onLeadRemoved } = renderActions();

    act(() => result.current.delete(lead));
    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(deleteLead).toHaveBeenCalledWith(lead.id);
    expect(readTable(client, tableKey)).toEqual({ rows: [], reloading: false });
    expect(onLeadRemoved).toHaveBeenCalledWith(lead.id);
  });
});

/**
 * Mounts lead actions with the lead already loaded in an isolated table cache, and selected-lead callbacks.
 * @example renderActions().result.current.edit(lead) // opens the lead's editor
 */
function renderActions() {
  const client = createTestQueryClient();
  seedTableRows(client, tableKey, [lead]);
  const onLeadSynced = vi.fn<NonNullable<LeadActionsOptions['onLeadSynced']>>();
  const onLeadRemoved = vi.fn<NonNullable<LeadActionsOptions['onLeadRemoved']>>();
  const hook = renderHook(() => useLeadActions({ tableQueryKey: tableKey, onLeadSynced, onLeadRemoved }), {
    wrapper: createQueryClientWrapper(client),
  });
  return { ...hook, client, onLeadSynced, onLeadRemoved };
}
