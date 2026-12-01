import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import useAccountData from './useAccountData';

const mockProgramData = {
  data: [{ id: 'program-1', title: 'Soft Skills' }],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

vi.mock('../../../../../auth/storage', () => ({
  getUser: () => ({ firstName: 'Sofia', lastName: 'Soft Skills', email: 'staff@example.test' }),
}));
vi.mock('../../../../../auth/authContext', () => ({
  useAuth: () => ({ role: 'staff' }),
}));
vi.mock('../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useProgramReferences: vi.fn(() => mockProgramData),
}));

describe('useAccountData', () => {
  it('exposes formatted identity and passes through assigned program references', () => {
    const { result } = renderHook(() => useAccountData());

    expect(useProgramReferences).toHaveBeenCalledWith({ assignedOnly: true });
    expect(result.current).toEqual({
      name: 'Sofia Soft Skills',
      email: 'staff@example.test',
      role: 'staff',
      programData: mockProgramData,
    });
  });
});
