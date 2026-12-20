import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import useYouthModal from './useYouthModal';

vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useSchoolReferences: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
}));

const schoolId = '00000000-0000-4000-8000-000000000001';
const addressId = '00000000-0000-4000-8000-000000000002';
const contactId = '00000000-0000-4000-8000-000000000003';
const wrapper = () => createQueryClientWrapper(createTestQueryClient());

describe('useYouthModal', () => {
  it('submits the narrow profile input', async () => {
    const profile = makeYouthProfile({
      firstName: 'Jamie',
      lastName: 'Test',
      schoolId,
      addresses: [{ id: addressId, address: '123 Main Street' }],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData: profile, onSave }), { wrapper: wrapper() });

    await act(() => result.current.handleSubmit(input => onSave(input))());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      firstName: 'Jamie',
      lastName: 'Test',
      dateOfBirth: null,
      schoolId,
      addresses: [{ id: addressId, address: '123 Main Street' }],
      contacts: [],
    });
  });

  it('submits legacy contacts without validating other profile fields', async () => {
    const legacy = makeYouthProfile({
      addresses: [{ id: addressId, address: '' }],
      contacts: [{ id: contactId, phoneNumber: '4165550100', type: 'parent' }],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData: legacy, mode: 'contact', onSave }), { wrapper: wrapper() });

    await act(() => result.current.handleSubmit(input => onSave(input))());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ contacts: [{ id: contactId, phoneNumber: '4165550100', type: 'parent' }] });
  });

  it('stops before saving when a saved contact loses its phone number', async () => {
    const profile = makeYouthProfile({ contacts: [{ id: contactId, phoneNumber: '', type: 'parent' }] });
    const onSave = vi.fn();
    const { result } = renderHook(() => useYouthModal({ youthData: profile, onSave }), { wrapper: wrapper() });

    await act(() => result.current.handleSubmit(input => onSave(input))());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.errors.contacts?.[0]?.phoneNumber?.message).toBe('Contact phone number is required');
  });
});
