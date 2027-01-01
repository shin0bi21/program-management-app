import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeLead } from '../../../../../../tests/factories/lead';
import type { SetLeadInput } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import useLeadModal from './useLeadModal';

const lead = makeLead();

describe('useLeadModal', () => {
  it('starts from the saved lead and submits every field', async () => {
    const onSave = vi.fn<(input: SetLeadInput) => void>();
    const { result } = renderHook(() => useLeadModal({ lead }));

    await act(() => result.current.register('school').onChange({ target: { name: 'school', value: 'Updated School' }, type: 'change' }));
    await act(() => result.current.handleSubmit(input => onSave(input))());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      youthFirstName: 'Avery',
      youthLastName: 'Outreach',
      dateOfBirth: lead.dateOfBirth,
      school: 'Updated School',
      contactPhoneNumber: '416-555-0142',
      contactRelationship: 'guardian',
      discoverySource: 'online',
      notes: null,
    });
  });
});
