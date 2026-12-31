import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeAccount } from '../../../../../tests/factories/account';
import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { AccountFilters } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { YouthModalProps } from '../../../../Youth/components/YouthModal/YouthModal';
import { revokeAccountInvite, setAccountStatus } from '../../api/accounts.api';
import type { AccountModalProps } from '../AccountModal/AccountModal';
import { getUserTableData } from './api/userTable.api';
import UserTable from './UserTable';

const modals = vi.hoisted(() => ({
  account: null as AccountModalProps | null,
  youth: null as YouthModalProps | null,
}));

// The forms and their saves belong to each modal's own tests.
vi.mock('../AccountModal/AccountModal', () => ({
  default: (props: AccountModalProps) => {
    modals.account = props;
    return null;
  },
}));
vi.mock('../../../../Youth/components/YouthModal/YouthModal', () => ({
  default: (props: YouthModalProps) => {
    modals.youth = props;
    return null;
  },
}));
vi.mock('./api/userTable.api', () => ({ getUserTableData: vi.fn() }));
vi.mock('../../api/accounts.api', () => ({ revokeAccountInvite: vi.fn(), setAccountStatus: vi.fn() }));

const account = makeAccount();
const invited = makeAccount({ status: 'invited', statusLabel: 'Invited' });
const filters: AccountFilters = { search: 'Alice', roles: ['admin'], statuses: ['active'] };
const tableProps = {
  queryKey: ['accounts'],
  filters,
  preferences: makeTablePreferences('name', true),
  canWrite: true,
  isAdmin: true,
  canInviteYouth: true,
  selection: {
    selectedAccountId: account.id, selectAccount: vi.fn(), updateSelectedAccount: vi.fn(), removeSelectedAccount: vi.fn(),
  },
};

describe('UserTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(modals, { account: null, youth: null });
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [account], nextCursor: null });
  });

  it('waits for restored preferences, then requests accounts with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<UserTable {...tableProps} ready={false} />);
    expect(getUserTableData).not.toHaveBeenCalled();

    rerender(<UserTable {...tableProps} />);

    expect(await screen.findByText('Alice Admin')).toBeInTheDocument();
    expect(getUserTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'name', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected account and selects the clicked row', async () => {
    renderWithQueryClient(<UserTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Alice Admin/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectAccount).toHaveBeenCalledExactlyOnceWith(account);
  });

  it('offers no way to add or change accounts to read-only users', async () => {
    renderWithQueryClient(<UserTable {...tableProps} canWrite={false} canInviteYouth={false} />);

    await screen.findByRole('row', { name: /Alice Admin/ });
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions for Alice Admin' })).not.toBeInTheDocument();
  });

  it('reloads the table after a staff member is invited', async () => {
    await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Invite Staff' }));
    act(() => modals.account!.onSaved(makeAccount({ id: 'account-2' })));

    await waitFor(() => expect(getUserTableData).toHaveBeenCalledTimes(2));
  });

  it('reloads the table after a youth is invited', async () => {
    await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Invite Youth' }));
    expect(modals.youth).toMatchObject({ inviteYouth: true });
    act(() => modals.youth!.onSaved(makeYouthProfile()));

    await waitFor(() => expect(getUserTableData).toHaveBeenCalledTimes(2));
  });

  it('opens the only permitted invitation directly', async () => {
    const { unmount } = renderWithQueryClient(<UserTable {...tableProps} isAdmin={false} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(modals.youth).toMatchObject({ inviteYouth: true });
    unmount();

    renderWithQueryClient(<UserTable {...tableProps} canInviteYouth={false} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(modals.account).not.toBeNull();
  });

  it('updates the row and selected account after an edit without reloading the table', async () => {
    const saved = makeAccount({ firstName: 'Alicia' });
    await renderLoadedTable();

    chooseAction('Edit');
    expect(modals.account!.account).toEqual(account);
    act(() => modals.account!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Alicia Admin/ })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedAccount).toHaveBeenCalledExactlyOnceWith(saved);
    expect(getUserTableData).toHaveBeenCalledOnce();
  });

  it('updates the row and selected account after a confirmed deactivation', async () => {
    const saved = makeAccount({ status: 'inactive', statusLabel: 'Inactive' });
    vi.mocked(setAccountStatus).mockResolvedValue(saved);
    await renderLoadedTable();

    chooseAction('Deactivate');
    expect(screen.getByRole('dialog', { name: 'Deactivate Account' })).toBeInTheDocument();
    expect(setAccountStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(tableProps.selection.updateSelectedAccount).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setAccountStatus).toHaveBeenCalledExactlyOnceWith(account.id, 'inactive');
    expect(await screen.findByText('Inactive')).toBeInTheDocument();
  });

  it('sends the active status after a confirmed activation', async () => {
    const inactive = makeAccount({ status: 'inactive', statusLabel: 'Inactive' });
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [inactive], nextCursor: null });
    vi.mocked(setAccountStatus).mockResolvedValue(account);
    await renderLoadedTable();

    chooseAction('Activate');
    expect(screen.getByRole('dialog', { name: 'Activate Account' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(setAccountStatus).toHaveBeenCalledExactlyOnceWith(account.id, 'active'));
  });

  it('removes the row and clears the selected account after a revoked invitation', async () => {
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [invited], nextCursor: null });
    vi.mocked(revokeAccountInvite).mockResolvedValue(undefined);
    await renderLoadedTable();

    chooseAction('Revoke Invite');
    expect(revokeAccountInvite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByText('Alice Admin')).not.toBeInTheDocument());
    expect(revokeAccountInvite).toHaveBeenCalledExactlyOnceWith(invited.id);
    expect(tableProps.selection.removeSelectedAccount).toHaveBeenCalledExactlyOnceWith(invited.id);
  });

  it('keeps the row when revoking fails', async () => {
    vi.mocked(getUserTableData).mockResolvedValue({ rows: [invited], nextCursor: null });
    vi.mocked(revokeAccountInvite).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Revoke Invite');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Alice Admin')).toBeInTheDocument();
    expect(tableProps.selection.removeSelectedAccount).not.toHaveBeenCalled();
  });
});

/** Shows the loaded account to an administrator. */
async function renderLoadedTable() {
  renderWithQueryClient(<UserTable {...tableProps} />);
  await screen.findByRole('row', { name: /Alice Admin/ });
}

/** Opens the account's row menu and clicks one of its actions. @example chooseAction('Edit') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Alice Admin' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
