import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { getProgramReferences } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import type { Account } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { getAccountReferenceData } from '../../../api/accounts.api';
import useAccountModal from './useAccountModal';

vi.mock('../../../api/accounts.api', () => ({
  getAccountReferenceData: vi.fn(),
}));

vi.mock('../../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramReferences: vi.fn(),
}));

type AccountModalOptions = Parameters<typeof useAccountModal>[0];

const softSkillsId = '00000000-0000-4000-8000-000000000001';
const dropInId = '00000000-0000-4000-8000-000000000002';
const account: Account = {
  id: 'account-1',
  firstName: 'Sam',
  lastName: 'Staff',
  email: 'sam@example.com',
  role: 'staff',
  roleLabel: 'Staff',
  status: 'active',
  statusLabel: 'Active',
  createdAt: '2026-08-01T00:00:00.000Z',
  programIds: [softSkillsId],
};

describe('useAccountModal', () => {
  it('loads assignable programs and saves the chosen role and programs for an edit', async () => {
    const programs = [{ id: softSkillsId, title: 'Soft Skills' }, { id: dropInId, title: 'Drop In' }];
    vi.mocked(getProgramReferences).mockResolvedValue(programs);
    vi.mocked(getAccountReferenceData).mockResolvedValue({
      roles: [
        { id: 'staff', name: 'Staff' },
        { id: 'project_manager', name: 'Project Manager' },
        { id: 'admin', name: 'Admin' },
        { id: 'youth', name: 'Youth' },
      ],
      statuses: [
        { id: 'invited', name: 'Invited' },
        { id: 'active', name: 'Active' },
        { id: 'inactive', name: 'Inactive' },
      ],
    });
    const onSave = vi.fn<AccountModalOptions['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAccountModal({ account, onSave }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.programs).toEqual(programs));
    expect(getProgramReferences).toHaveBeenCalledWith({ includeInternal: true }, { signal: expect.any(AbortSignal) });
    await act(() => result.current.selectRole('admin'));
    await act(() => result.current.selectProgramIds([softSkillsId, dropInId]));
    await act(() => result.current.handleSubmit(input => onSave(input))());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      firstName: 'Sam',
      lastName: 'Staff',
      email: 'sam@example.com',
      role: 'admin',
      programIds: [softSkillsId, dropInId],
    }));
  });
});
