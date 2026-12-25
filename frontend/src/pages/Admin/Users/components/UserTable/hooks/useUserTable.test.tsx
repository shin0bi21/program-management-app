import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type { Account } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import useUserTable from './useUserTable';

const menu = vi.hoisted<{ items: ActionItem[] }>(() => ({ items: [] }));

vi.mock('../../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div data-testid="account-actions" />;
  },
}));

const account: Account = {
  id: 'account-1', firstName: 'Alice', lastName: 'Admin', email: 'alice@example.com',
  role: 'admin', roleLabel: 'Admin', status: 'active', statusLabel: 'Active', createdAt: '2026-01-01T00:00:00.000Z',
  programIds: [],
};

describe('useUserTable', () => {
  beforeEach(() => {
    menu.items = [];
  });

  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useUserTable({
      canWrite: false, isAdmin: true, actions: { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it.each([
    ['active administrator', account, true, ['edit', 'deactivate']],
    ['active project manager', { ...account, role: 'project_manager' as const }, true, ['edit', 'deactivate']],
    ['invited staff member', { ...account, role: 'staff' as const, status: 'invited' as const }, true, ['edit', 'revoke']],
    ['inactive youth', { ...account, role: 'youth' as const, status: 'inactive' as const }, true, ['activate']],
    ['active staff for a non-admin viewer', { ...account, role: 'staff' as const }, false, ['deactivate']],
  ])('maps actions for an %s', (_scenario, value, isAdmin, ids) => {
    const actions = { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useUserTable({ canWrite: true, isAdmin, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionsColumn, value)}</>);
    expect(menu.items.map(item => item.id)).toEqual(ids);
  });

  it('sends edit, revoke, and the chosen status to the account actions', () => {
    const actions = { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useUserTable({ canWrite: true, isAdmin: true, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionsColumn, account)}</>);
    menu.items.find(item => item.id === 'edit')!.onClick();
    menu.items.find(item => item.id === 'deactivate')!.onClick();
    expect(actions.edit).toHaveBeenCalledWith(account);
    expect(actions.setStatus).toHaveBeenCalledWith(account, 'inactive');

    const inactive = { ...account, status: 'inactive' as const };
    render(<>{renderTableCell(actionsColumn, inactive)}</>);
    menu.items.find(item => item.id === 'activate')!.onClick();
    expect(actions.setStatus).toHaveBeenCalledWith(inactive, 'active');

    const invited = { ...account, status: 'invited' as const };
    render(<>{renderTableCell(actionsColumn, invited)}</>);
    menu.items.find(item => item.id === 'revoke')!.onClick();
    expect(actions.revoke).toHaveBeenCalledWith(invited);
  });
});
