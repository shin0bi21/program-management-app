import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import useYouthModal from './useYouthModal';

vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useSchoolReferences: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
}));

describe('useYouthModal', () => {
  it('submits the narrow normalized profile input', async () => {
    const profile = makeYouthProfile({
      firstName: ' Jamie ',
      lastName: ' Test ',
      schoolId: 'school-1',
      addresses: [{ id: 'address-1', address: ' 123 Main Street ' }],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData: profile, onSave }));

    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      firstName: 'Jamie',
      lastName: 'Test',
      dateOfBirth: null,
      schoolId: 'school-1',
      addresses: [{ id: 'address-1', address: '123 Main Street' }],
      contacts: [],
    });
  });

  it('submits legacy contacts without validating other profile fields', async () => {
    const legacy = makeYouthProfile({
      addresses: [{ id: 'address-1', address: '' }],
      contacts: [{ id: 'contact-1', phoneNumber: '4165550100', type: 'parent' }],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData: legacy, mode: 'contact', onSave }));

    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith([{ id: 'contact-1', phoneNumber: '4165550100', type: 'parent' }]);
  });

  it('stops before saving when a saved contact loses its phone number', async () => {
    const profile = makeYouthProfile({ contacts: [{ id: 'contact-1', phoneNumber: ' ', type: 'parent' }] });
    const onSave = vi.fn();
    const { result } = renderHook(() => useYouthModal({ youthData: profile, onSave }));

    await act(() => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.statusMessages.error).toBe('Contact 1: Phone number is required');
  });
});
