import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeAccount } from '../../../../../tests/factories/account';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { AccountFilters } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { getUserTableData } from './api/userTable.api';
import UserTable from './UserTable';

vi.mock('./api/userTable.api', () => ({ getUserTableData: vi.fn() }));

const account = makeAccount();
const filters: AccountFilters = { search: 'Alice', roles: ['admin'], statuses: ['active'] };
const tableProps = {
  queryKey: ['accounts', 'table'],
  filters,
  preferences: makeTablePreferences('name', true),
  canWrite: false,
  isAdmin: true,
  actions: { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() },
  selection: { selectedAccountId: account.id, selectAccount: vi.fn() },
};

describe('UserTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [account], nextCursor: null });
  });

  it('waits for restored preferences, then requests accounts with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<UserTable {...tableProps} ready={false} />);
    expect(getUserTableData).not.toHaveBeenCalled();

    rerender(<UserTable {...tableProps} />);

    expect(await screen.findByText('Alice Admin')).toBeInTheDocument();
    expect(getUserTableData).toHaveBeenCalledExactlyOnceWith(
      filters,
      { signal: expect.any(AbortSignal) },
      { key: 'name', direction: 'desc', cursor: null },
    );
  });

  it('marks the selected account and selects the clicked row', async () => {
    renderWithQueryClient(<UserTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Alice Admin/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectAccount).toHaveBeenCalledExactlyOnceWith(account);
  });
});
