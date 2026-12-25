import type { ComponentProps } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { getProgramReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getAccountReferenceData } from '../../api/accounts.api';
import AccountModal from './AccountModal';

vi.mock('../../api/accounts.api', () => ({
  getAccountReferenceData: vi.fn(),
}));

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramReferences: vi.fn(),
}));

it('submits an invitation for the selected role', async () => {
  vi.mocked(getProgramReferences).mockResolvedValue([]);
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
  const user = userEvent.setup();
  const onSave = vi.fn<ComponentProps<typeof AccountModal>['onSave']>().mockResolvedValue(undefined);
  renderOpenModal(AccountModal, { onSave });

  await user.type(screen.getByLabelText('First Name *'), 'Project');
  await user.type(screen.getByLabelText('Last Name *'), 'Manager');
  await user.type(screen.getByLabelText('Email *'), 'manager@example.com');
  await user.click(screen.getByRole('combobox', { name: 'Role' }));
  await user.click(screen.getByRole('option', { name: 'Project Manager' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({
    firstName: 'Project',
    lastName: 'Manager',
    email: 'manager@example.com',
    role: 'project_manager',
    programIds: [],
  }));
});
