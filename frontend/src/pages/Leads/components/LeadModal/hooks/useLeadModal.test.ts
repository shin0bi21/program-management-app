import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Lead } from '../../../types';
import useLeadModal from './useLeadModal';

const values = {
  youthFirstName: ' Avery ',
  youthLastName: ' Outreach ',
  dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
  school: ' Test School ',
  contactPhoneNumber: ' 416-555-0142 ',
  contactRelationship: 'guardian' as const,
  discoverySource: 'online' as const,
  notes: ' Call next week. ',
};
const lead = {
  id: 'lead-1',
  youthFirstName: 'Avery',
  youthLastName: 'Outreach',
} as Lead;

describe('useLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes creation input and delegates saving to its owner', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useLeadModal({ onSave }));

    await act(() => result.current.onValid(values));

    expect(onSave).toHaveBeenCalledWith({
      youthFirstName: 'Avery',
      youthLastName: 'Outreach',
      dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
      school: 'Test School',
      contactPhoneNumber: '416-555-0142',
      contactRelationship: 'guardian',
      discoverySource: 'online',
      notes: 'Call next week.',
    });
  });

  it('submits updated fields for an existing lead', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useLeadModal({ lead, onSave }));

    await act(() => result.current.onValid({ ...values, school: ' Updated School ' }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      school: 'Updated School',
    }));
  });

  it('reports save failures in submission state', async () => {
    const onSave = vi.fn<Parameters<typeof useLeadModal>[0]['onSave']>().mockRejectedValue(new Error('Could not create lead'));
    const { result } = renderHook(() => useLeadModal({ onSave }));

    await act(() => result.current.onValid(values));

    expect(result.current.submitStatus).toBe('error');
    expect(result.current.error).toBe('Could not create lead');
  });
});
