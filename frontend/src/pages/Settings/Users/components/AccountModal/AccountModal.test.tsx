import type { ComponentProps } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { getProgramReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import AccountModal from './AccountModal';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramReferences: vi.fn(),
}));

it('submits a trimmed invitation for the selected role', async () => {
  vi.mocked(getProgramReferences).mockResolvedValue([]);
  const user = userEvent.setup();
  const onSave = vi.fn<ComponentProps<typeof AccountModal>['onSave']>().mockResolvedValue(undefined);
  renderWithQueryClient(<AccountModal onClose={vi.fn()} onSave={onSave} />);

  await user.type(screen.getByLabelText('First Name *'), ' Project ');
  await user.type(screen.getByLabelText('Last Name *'), ' Manager ');
  await user.type(screen.getByLabelText('Email *'), ' manager@example.com ');
  await user.click(screen.getByRole('button', { name: 'Role' }));
  await user.click(screen.getByRole('menuitemradio', { name: 'Project Manager' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({
    firstName: 'Project',
    lastName: 'Manager',
    email: 'manager@example.com',
    role: 'project_manager',
    programIds: [],
  }));
});
