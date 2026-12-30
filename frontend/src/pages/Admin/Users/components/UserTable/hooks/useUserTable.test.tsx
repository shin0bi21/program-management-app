import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type { Account } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import useUserTable from './useUserTable';

const account: Account = {
  id: 'account-1', firstName: 'Alice', lastName: 'Admin', email: 'alice@example.com',
  role: 'admin', roleLabel: 'Admin', status: 'active', statusLabel: 'Active', createdAt: '2026-01-01T00:00:00.000Z',
  programIds: [],
};

describe('useUserTable', () => {
  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useUserTable({
      canWrite: false, isAdmin: true, actions: { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it.each([
    ['active administrator', account, true, ['Edit', 'Deactivate']],
    ['invited staff member', { ...account, role: 'staff' as const, status: 'invited' as const }, true, ['Edit', 'Revoke Invite']],
    ['inactive youth', { ...account, role: 'youth' as const, status: 'inactive' as const }, true, ['Activate']],
    ['active staff for a non-admin viewer', { ...account, role: 'staff' as const }, false, ['Deactivate']],
  ])('maps actions for an %s', (_scenario, value, isAdmin, labels) => {
    const actions = { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useUserTable({ canWrite: true, isAdmin, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionsColumn, value)}</>);
    openMenu();
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(labels);
  });

  it('sends edit, revoke, and the chosen status to the account actions', () => {
    const actions = { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useUserTable({ canWrite: true, isAdmin: true, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    const { rerender } = render(<>{renderTableCell(actionsColumn, account)}</>);
    chooseAction('Edit');
    chooseAction('Deactivate');
    expect(actions.edit).toHaveBeenCalledWith(account);
    expect(actions.setStatus).toHaveBeenCalledWith(account, 'inactive');

    const inactive = { ...account, status: 'inactive' as const };
    rerender(<>{renderTableCell(actionsColumn, inactive)}</>);
    chooseAction('Activate');
    expect(actions.setStatus).toHaveBeenCalledWith(inactive, 'active');

    const invited = { ...account, status: 'invited' as const };
    rerender(<>{renderTableCell(actionsColumn, invited)}</>);
    chooseAction('Revoke Invite');
    expect(actions.revoke).toHaveBeenCalledWith(invited);
  });
});

/**
 * Opens the account's row menu and clicks one of its actions.
 * @param label - Visible action name.
 * @example chooseAction('Edit')
 */
function chooseAction(label: string) {
  openMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}

/** Opens the rendered account's row menu. @example openMenu() // its actions are on screen */
function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Alice Admin' }));
}
