import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { useYouthModal } from './useYouthModal';

vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useSchoolReferences: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
}));

const formData = {
  firstName: ' Jamie ',
  lastName: ' Test ',
  email: ' youth@example.com ',
  dateOfBirth: '2012-08-19',
  schoolId: 'school-1',
  addresses: [{ address: '123 Main Street' }],
  contacts: [
    { id: '', phoneNumber: ' 4165550100 ', type: 'parent' as const },
    { id: '', phoneNumber: '', type: 'guardian' as const },
  ],
};

describe('useYouthModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('submits the narrow normalized profile input', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ inviteYouth: true, onSave }));

    await act(async () => result.current.onValid(formData));

    expect(onSave).toHaveBeenCalledWith({
      firstName: 'Jamie',
      lastName: 'Test',
      email: 'youth@example.com',
      dateOfBirth: '2012-08-19',
      schoolId: 'school-1',
      addresses: [{ address: '123 Main Street' }],
      contacts: [{ phoneNumber: '4165550100', type: 'parent' }],
    });
  });

  it.each([undefined, null, '2012-08-19'])('submits blank DOB as null for a profile with DOB %s', async dateOfBirth => {
    const youthData = dateOfBirth === undefined ? undefined : makeYouthProfile({ dateOfBirth });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData, onSave }));

    await act(async () => result.current.onValid({ ...formData, dateOfBirth: '' }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dateOfBirth: null }));
  });

  it('submits legacy contacts without validating other profile fields', async () => {
    const legacy = makeYouthProfile({
      dateOfBirth: null,
      addresses: [{ id: 'address-1', address: '' }],
      contacts: [{ id: 'contact-1', phoneNumber: '4165550100', type: 'parent' }],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthModal({ youthData: legacy, mode: 'contact', onSave }));

    await act(async () => result.current.rhfHandleSubmit(result.current.onValid)());

    expect(onSave).toHaveBeenCalledWith([{ id: 'contact-1', phoneNumber: '4165550100', type: 'parent' }]);
    expect(result.current.submitStatus).toBe('success');
  });

  it('reports a rejected save so the draft can be retried', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Server unavailable'));
    const { result } = renderHook(() => useYouthModal({ youthData: makeYouthProfile(), onSave }));

    await act(async () => result.current.rhfHandleSubmit(result.current.onValid)());

    expect(result.current.submitStatus).toBe('error');
    expect(result.current.error).toBe('Server unavailable');
  });

  it('stops before saving when nested profile data is invalid', async () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useYouthModal({ onSave }));

    await act(async () => result.current.onValid({
      ...formData,
      contacts: [{ id: 'contact-1', phoneNumber: ' ', type: 'parent' }],
    }));

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.error).toBe('Contact 1: Phone number is required');
  });
});
